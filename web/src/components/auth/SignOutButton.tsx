"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Loader2, LogOut } from "lucide-react";

interface SignOutButtonProps {
  /** "topbar": nút có chữ rõ ràng trên thanh trên cùng; "sidebar": nút rộng ở đáy sidebar; "icon": nút gọn khi sidebar thu nhỏ */
  variant?: "topbar" | "sidebar" | "icon";
  className?: string;
}

export function SignOutButton({
  variant = "topbar",
  className = "",
}: SignOutButtonProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (signingOut) return;
    setSigningOut(true);

    try {
      const supabase = createClient();
      // Xóa phiên phía client trước để đồng bộ sự kiện SIGNED_OUT sang các tab khác
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      // Gọi route server để xóa sạch toàn bộ HttpOnly session cookies
      await fetch("/auth/signout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "x-signout-fetch": "1" },
      }).catch(() => undefined);
    } finally {
      router.replace("/login?reason=signed_out");
      router.refresh();
    }
  }

  if (variant === "icon") {
    return (
      <form action="/auth/signout" method="post" onSubmit={handleSignOut}>
        <button
          type="submit"
          disabled={signingOut}
          aria-label="Đăng xuất"
          title="Đăng xuất"
          className={`inline-flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-60 ${className}`}
        >
          {signingOut ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            <LogOut aria-hidden="true" className="h-4 w-4" />
          )}
        </button>
      </form>
    );
  }

  if (variant === "sidebar") {
    return (
      <form
        action="/auth/signout"
        method="post"
        onSubmit={handleSignOut}
        className="w-full"
      >
        <button
          type="submit"
          disabled={signingOut}
          aria-label="Đăng xuất"
          className={`flex min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60 ${className}`}
        >
          {signingOut ? (
            <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
          )}
          <span>{signingOut ? "Đang đăng xuất..." : "Đăng xuất"}</span>
        </button>
      </form>
    );
  }

  return (
    <form action="/auth/signout" method="post" onSubmit={handleSignOut}>
      <button
        type="submit"
        disabled={signingOut}
        aria-label="Đăng xuất"
        title="Đăng xuất khỏi tài khoản"
        className={`inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60 ${className}`}
      >
        {signingOut ? (
          <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
        )}
        <span className="hidden sm:inline">
          {signingOut ? "Đang thoát..." : "Đăng xuất"}
        </span>
      </button>
    </form>
  );
}

