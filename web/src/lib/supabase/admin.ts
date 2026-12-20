import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Tạo Supabase Admin client bằng SUPABASE_SERVICE_ROLE_KEY.
 * CHỈ được phép dùng ở Server Route (/api/...) cho các thao tác bảo mật phía server
 * như trừ AI credit hoặc chấm điểm Game Live (tuyệt đối không dùng ở Client).
 */
export function createAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "Thiếu cấu hình NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trên server."
    );
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

