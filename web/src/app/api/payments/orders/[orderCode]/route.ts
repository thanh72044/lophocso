import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  buildTransferDescription,
  buildVietQrImageUrl,
  type PaymentOrderRow,
} from "@/lib/billing/packages";
import { getServerBankConfig } from "@/lib/billing/vietqrServer";

const ORDER_CODE_RE = /^LHS[0-9A-Z]{6,20}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ orderCode: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để kiểm tra trạng thái đơn hàng." },
        { status: 401 }
      );
    }

    const { orderCode: rawCode } = await context.params;
    const orderCode = (rawCode ?? "").trim().toUpperCase();
    if (!ORDER_CODE_RE.test(orderCode)) {
      return NextResponse.json(
        { error: "Mã đơn hàng không hợp lệ." },
        { status: 400 }
      );
    }

    const [{ data: orderData }, { data: profileData }] = await Promise.all([
      supabase
        .from("payment_orders")
        .select(
          "id, user_id, order_code, package_type, amount_vnd, status, paid_at, created_at"
        )
        .eq("user_id", user.id)
        .eq("order_code", orderCode)
        .maybeSingle(),
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    ]);

    if (!orderData) {
      return NextResponse.json(
        { error: "Không tìm thấy đơn thanh toán này." },
        { status: 404 }
      );
    }

    const order = orderData as PaymentOrderRow;
    const bankInfo = getServerBankConfig();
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

    const profile = profileData as {
      plan?: "free" | "pro" | null;
      plan_expires_at?: string | null;
      ai_credits?: number | null;
    } | null;

    return NextResponse.json(
      {
        order,
        transferContent,
        qrUrl,
        bankInfo,
        account: {
          plan: profile?.plan ?? "free",
          planExpiresAt: profile?.plan_expires_at ?? null,
          aiCredits: Number(profile?.ai_credits ?? 5),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/payments/orders/[orderCode] error:", err);
    return NextResponse.json(
      { error: "Không thể kiểm tra đơn thanh toán lúc này." },
      { status: 500 }
    );
  }
}

