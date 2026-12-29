import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import {
  BETA_DEFAULT_AI_CREDITS,
  isBetaFullAccessEnabled,
} from "@/lib/auth/permissions";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Thiếu cấu hình SUPABASE_SERVICE_ROLE_KEY trên server.");
  }
  return createSupabaseAdminClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Trong giai đoạn Beta Full Access, tự động nâng hạn mức khởi tạo từ 5 -> 20 lượt AI
 * MỘT LẦN DUY NHẤT cho tài khoản mới chưa từng sử dụng AI (chống spam cấp lại khi đã xài hết).
 */
export async function ensureBetaAiCreditsIfEligible(
  userId: string,
  currentCredits: number
): Promise<number> {
  if (!isBetaFullAccessEnabled()) return currentCredits;
  if (currentCredits >= BETA_DEFAULT_AI_CREDITS || currentCredits > 5) {
    return currentCredits;
  }

  try {
    const admin = getAdminClient();
    const { count } = await admin
      .from("ai_usage_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);

    if ((count ?? 0) > 0) {
      return currentCredits;
    }

    const { data } = await admin
      .from("profiles")
      .update({
        ai_credits: BETA_DEFAULT_AI_CREDITS,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .eq("ai_credits", currentCredits)
      .select("ai_credits")
      .maybeSingle();

    if (data && typeof (data as { ai_credits?: number }).ai_credits === "number") {
      return (data as { ai_credits: number }).ai_credits;
    }
  } catch {
    // Không làm gián đoạn tải trang nếu lỗi tạm thời
  }
  return currentCredits;
}

export async function getUserAiCredits(userId: string): Promise<number> {
  const admin = getAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("ai_credits")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error("Không đọc được số lượt AI: " + error.message);
  }
  const raw = Number((data as { ai_credits?: number } | null)?.ai_credits ?? 0);
  const safe = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  return ensureBetaAiCreditsIfEligible(userId, safe);
}

/**
 * Trừ 1 lượt AI an toàn sau khi gọi AI thành công (Admin không bị trừ).
 * Đồng thời ghi nhật ký vào `ai_usage_logs`.
 */
export async function consumeAiCredit(params: {
  userId: string;
  isAdmin: boolean;
  action: "generate_questions" | "variant_question" | "student_comment";
  tokensUsed?: number;
}): Promise<{ ok: boolean; remainingCredits: number | null; error?: string }> {
  const admin = getAdminClient();

  if (params.isAdmin) {
    await admin
      .from("ai_usage_logs")
      .insert({
        user_id: params.userId,
        action: params.action,
        tokens_used: Math.max(0, Math.floor(params.tokensUsed ?? 0)),
      })
      .then(() => undefined, () => undefined);
    return { ok: true, remainingCredits: null };
  }

  // Đọc & cập nhật có điều kiện để tránh âm lượt khi người dùng bấm trùng
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await getUserAiCredits(params.userId);
    if (current <= 0) {
      return {
        ok: false,
        remainingCredits: 0,
        error:
          "Bạn đã hết lượt AI miễn phí. Vui lòng nạp thêm lượt hoặc nâng cấp gói Pro để tiếp tục.",
      };
    }

    const nextCredits = current - 1;
    const { data, error } = await admin
      .from("profiles")
      .update({
        ai_credits: nextCredits,
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.userId)
      .eq("ai_credits", current)
      .select("ai_credits")
      .maybeSingle();

    if (error) {
      throw new Error("Không cập nhật được lượt AI: " + error.message);
    }

    if (data) {
      await admin
        .from("ai_usage_logs")
        .insert({
          user_id: params.userId,
          action: params.action,
          tokens_used: Math.max(0, Math.floor(params.tokensUsed ?? 0)),
        })
        .then(() => undefined, () => undefined);
      return {
        ok: true,
        remainingCredits: Number((data as { ai_credits: number }).ai_credits),
      };
    }
  }

  return {
    ok: false,
    remainingCredits: await getUserAiCredits(params.userId),
    error: "Hệ thống đang xử lý lượt AI trước đó. Vui lòng thử lại sau 2 giây.",
  };
}

