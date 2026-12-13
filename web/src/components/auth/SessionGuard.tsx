"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const CHECK_THROTTLE_MS = 30_000;
const HEARTBEAT_INTERVAL_MS = 10 * 60_000;

/**
 * Giám sát phiên đăng nhập (session) phía trình duyệt:
 * - Đồng bộ trạng thái đăng xuất / đổi mật khẩu xuyên suốt các tab qua `onAuthStateChange`.
 * - Tự kiểm tra và gia hạn phiên khi người dùng quay lại tab hoặc định kỳ mỗi 10 phút.
 * - Ngăn nút Back (bfcache) hiển thị lại trang đã đăng xuất.
 */
export function SessionGuard() {
  const router = useRouter();
  const pathname = usePathname();
  const lastCheckRef = useRef<number>(0);
  const redirectingRef = useRef<boolean>(false);

  useEffect(() => {
    const supabase = createClient();

    function redirectToLogin(reason: "signed_out" | "session_expired") {
      if (redirectingRef.current) return;
      redirectingRef.current = true;
      const params = new URLSearchParams({ reason });
      if (
        reason === "session_expired" &&
        pathname &&
        pathname.startsWith("/") &&
        !pathname.startsWith("/login")
      ) {
        params.set("next", pathname);
      }
      // Tải lại tài liệu để xóa sạch bộ nhớ cache trang của tài khoản cũ trên trình duyệt
      const targetUrl = new URL(
        `/login?${params.toString()}`,
        window.location.origin
      ).toString();
      window.location.replace(targetUrl);
    }

    async function verifyActiveSession(force = false) {
      const now = Date.now();
      if (!force && now - lastCheckRef.current < CHECK_THROTTLE_MS) return;
      lastCheckRef.current = now;

      try {
        const { data, error } = await supabase.auth.getUser();
        if (error || !data.user) {
          redirectToLogin("session_expired");
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời (mất Wi-Fi chốc lát), không tự đẩy giáo viên khi đang gõ bài
      }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        redirectToLogin("signed_out");
      } else if (event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        router.refresh();
      }
    });

    function handleVisibility() {
      if (document.visibilityState === "visible") {
        void verifyActiveSession(false);
      }
    }

    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        void verifyActiveSession(true);
      }
    }

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pageshow", handlePageShow);
    const intervalId = window.setInterval(
      () => void verifyActiveSession(true),
      HEARTBEAT_INTERVAL_MS
    );

    return () => {
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pageshow", handlePageShow);
      window.clearInterval(intervalId);
    };
  }, [pathname, router]);

  return null;
}

