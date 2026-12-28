import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAdminUser, resolveUserRole } from "@/lib/auth/permissions";
import {
  buildTransferDescription,
  buildVietQrImageUrl,
  generateOrderCode,
  getBillingPackage,
  type PaymentOrderRow,
} from "@/lib/billing/packages";
import { getServerBankConfig } from "@/lib/billing/vietqrServer";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để xem lịch sử đơn hàng." },
        { status: 401 }
      );
    }

    const [{ data: profileData }, { data: ordersData }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("payment_orders")
        .select(
          "id, user_id, order_code, package_type, amount_vnd, status, paid_at, created_at"
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    const profile = profileData as {
      role?: string | null;
      plan?: "free" | "pro" | null;
      plan_expires_at?: string | null;
      ai_credits?: number | null;
    } | null;

    const role = resolveUserRole(profile?.role, user.app_metadata);

    return NextResponse.json({
      account: {
        plan: profile?.plan ?? "free",
        planExpiresAt: profile?.plan_expires_at ?? null,
        aiCredits: Number(profile?.ai_credits ?? 5),
        isAdmin: isAdminUser({ role }),
      },
      bankInfo: getServerBankConfig(),
      orders: (ordersData as PaymentOrderRow[] | null) ?? [],
    });
  } catch (err) {
    console.error("GET /api/payments/orders error:", err);
    return NextResponse.json(
      { error: "Không thể tải danh sách đơn thanh toán." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để tạo mã thanh toán VietQR." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      packageType?: string;
    };
    const pkg = getBillingPackage(body.packageType);
    if (!pkg) {
      return NextResponse.json(
        { error: "Gói cước được chọn không hợp lệ." },
        { status: 400 }
      );
    }

    const bankInfo = getServerBankConfig();

    // Tái sử dụng đơn pending cùng gói vừa tạo trong 15 phút gần đây để tránh sinh quá nhiều đơn rác
    const fifteenMinAgoIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data: recentPending } = await supabase
      .from("payment_orders")
      .select(
        "id, user_id, order_code, package_type, amount_vnd, status, paid_at, created_at"
      )
      .eq("user_id", user.id)
      .eq("package_type", pkg.id)
      .eq("amount_vnd", pkg.amountVnd)
      .eq("status", "pending")
      .gte("created_at", fifteenMinAgoIso)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let order = (recentPending as PaymentOrderRow | null) ?? null;

    if (!order) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const orderCode = generateOrderCode();
        const { data: created, error: insertErr } = await supabase
          .from("payment_orders")
          .insert({
            user_id: user.id,
            order_code: orderCode,
            package_type: pkg.id,
            amount_vnd: pkg.amountVnd,
            status: "pending",
          })
          .select(
            "id, user_id, order_code, package_type, amount_vnd, status, paid_at, created_at"
          )
          .single();

        if (!insertErr && created) {
          order = created as PaymentOrderRow;
          break;
        }
      }
    }

    if (!order) {
      return NextResponse.json(
        { error: "Không thể khởi tạo đơn thanh toán lúc này. Vui lòng thử lại." },
        { status: 500 }
      );
    }

    const transferContent = buildTransferDescription(order.order_code);
    const qrUrl = bankInfo.configured
      ? buildVietQrImageUrl({
          bankBin: bankInfo.bankBin,
          accountNo: bankInfo.accountNo,
          accountName: bankInfo.accountName,
          amountVnd: order.amount_vnd,
          description: transferContent,
        })
      : null;

    return NextResponse.json({
      order,
      transferContent,
      qrUrl,
      bankInfo,
    });
  } catch (err) {
    console.error("POST /api/payments/orders error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi tạo mã VietQR." },
      { status: 500 }
    );
  }
}

