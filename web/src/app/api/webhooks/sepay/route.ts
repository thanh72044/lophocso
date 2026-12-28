import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  computeNextPlanState,
  extractOrderCodeFromTransferText,
  getBillingPackage,
  parseSepayOrCassoPayload,
  verifyWebhookSecret,
  type PaymentOrderRow,
} from "@/lib/billing/packages";

/**
 * Webhook nhận thông báo chuyển khoản tự động từ SePay / Casso.
 * Bảo mật bằng SEPAY_WEBHOOK_SECRET (Authorization: Apikey <secret> / Bearer <secret> / secure-token).
 * Idempotent tuyệt đối: chỉ nâng gói / cộng lượt 1 lần duy nhất cho mỗi đơn pending.
 */
export async function POST(request: Request) {
  try {
    const expectedSecret = (process.env.SEPAY_WEBHOOK_SECRET ?? "").trim();
    if (!expectedSecret || expectedSecret === "your-sepay-secret-key") {
      return NextResponse.json(
        { error: "Webhook thanh toán chưa được cấu hình SEPAY_WEBHOOK_SECRET." },
        { status: 503 }
      );
    }

    const isVerified = verifyWebhookSecret({
      authorizationHeader: request.headers.get("authorization"),
      secureTokenHeader: request.headers.get("secure-token"),
      apiKeyHeader: request.headers.get("x-api-key"),
      expectedSecret,
    });

    if (!isVerified) {
      return NextResponse.json(
        { error: "Xác thực chữ ký Webhook không hợp lệ." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const transfers = parseSepayOrCassoPayload(body);

    if (transfers.length === 0) {
      return NextResponse.json({
        success: true,
        processedCount: 0,
        note: "Không có giao dịch tiền vào cần xử lý.",
      });
    }

    const admin = createAdminClient();
    const processedOrders: Array<{
      orderCode: string;
      status: string;
      reason?: string;
    }> = [];

    for (const transfer of transfers) {
      const orderCode = extractOrderCodeFromTransferText(transfer.content);
      if (!orderCode) {
        continue;
      }

      const { data: orderData } = await admin
        .from("payment_orders")
        .select(
          "id, user_id, order_code, package_type, amount_vnd, status, paid_at, created_at"
        )
        .eq("order_code", orderCode)
        .maybeSingle();

      if (!orderData) {
        processedOrders.push({
          orderCode,
          status: "ignored",
          reason: "Không tìm thấy đơn hàng khớp mã.",
        });
        continue;
      }

      const order = orderData as PaymentOrderRow;
      if (order.status === "paid") {
        processedOrders.push({
          orderCode,
          status: "already_paid",
        });
        continue;
      }

      if (transfer.amountVnd < order.amount_vnd) {
        processedOrders.push({
          orderCode,
          status: "underpaid",
          reason: `Số tiền chuyển (${transfer.amountVnd}) nhỏ hơn giá gói (${order.amount_vnd}).`,
        });
        continue;
      }

      const pkg = getBillingPackage(order.package_type);
      if (!pkg) {
        processedOrders.push({
          orderCode,
          status: "invalid_package",
        });
        continue;
      }

      // Chốt trạng thái thanh toán kiểu atomic (WHERE status = 'pending') chống webhook gửi trùng 2 lần cùng lúc
      const nowIso = new Date().toISOString();
      const { data: claimedOrder, error: claimErr } = await admin
        .from("payment_orders")
        .update({
          status: "paid",
          paid_at: nowIso,
        })
        .eq("id", order.id)
        .eq("status", "pending")
        .select("id, user_id, order_code, package_type")
        .maybeSingle();

      if (claimErr || !claimedOrder) {
        processedOrders.push({
          orderCode,
          status: "already_processed",
        });
        continue;
      }

      // Đọc profile hiện tại & cộng dồn gói Pro / lượt AI
      const { data: profileData } = await admin
        .from("profiles")
        .select("*")
        .eq("id", order.user_id)
        .maybeSingle();

      const profile = profileData as {
        plan?: "free" | "pro" | null;
        plan_expires_at?: string | null;
        ai_credits?: number | null;
      } | null;

      const nextState = computeNextPlanState({
        currentPlan: profile?.plan === "pro" ? "pro" : "free",
        currentExpiresAt: profile?.plan_expires_at ?? null,
        currentAiCredits: Number(profile?.ai_credits ?? 0),
        pkg,
        nowMs: Date.now(),
      });

      const { error: profileErr } = await admin
        .from("profiles")
        .update({
          plan: nextState.plan,
          plan_expires_at: nextState.planExpiresAt,
          ai_credits: nextState.aiCredits,
          updated_at: nowIso,
        })
        .eq("id", order.user_id);

      if (profileErr) {
        console.error(
          "Webhook cập nhật profile thất bại cho đơn",
          orderCode,
          profileErr
        );
        return NextResponse.json(
          { error: "Lỗi cập nhật quyền lợi tài khoản sau thanh toán." },
          { status: 500 }
        );
      }

      processedOrders.push({
        orderCode,
        status: "paid",
      });
    }

    return NextResponse.json({
      success: true,
      processedCount: processedOrders.length,
      processedOrders,
    });
  } catch (err) {
    console.error("POST /api/webhooks/sepay error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi xử lý webhook thanh toán." },
      { status: 500 }
    );
  }
}

