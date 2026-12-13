"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Loader2, Mail, User, Sparkles, ArrowLeft } from "lucide-react";

type AuthMode = "login" | "register" | "forgot";

export function LoginForm() {
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") ?? "/dashboard";
  const nextPath =
    rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : "/dashboard";
  const callbackError = searchParams.get("error");
  const authReason = searchParams.get("reason");

  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    callbackError === "auth_callback_failed"
      ? "Xác thực không thành công hoặc liên kết đã hết hạn. Vui lòng thử lại."
      : authReason === "session_expired"
        ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục."
        : null
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(
    authReason === "signed_out" ? "Bạn đã đăng xuất khỏi tài khoản." : null
  );

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const supabase = createClient();

      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
          }
        );

        if (error) {
          setErrorMsg(error.message);
          return;
        }

        setSuccessMsg(
          "Đã gửi liên kết đặt lại mật khẩu tới email của bạn. Hãy mở hộp thư (cả mục Spam) và bấm vào link để nhập mật khẩu mới."
        );
        return;
      }

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          setErrorMsg(
            error.message.includes("Invalid login credentials")
              ? "Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại."
              : error.message.includes("Email not confirmed")
                ? "Email chưa được xác nhận. Hãy kiểm tra hộp thư đến của bạn."
                : error.message
          );
          return;
        }

        // Điều hướng tải lại toàn bộ tài liệu để xóa sạch Router Cache của phiên cũ (nếu có)
        window.location.href = nextPath;
      } else {
        if (!fullName.trim()) {
          setErrorMsg("Vui lòng nhập họ tên giáo viên.");
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
            },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });

        if (error) {
          setErrorMsg(error.message);
          return;
        }

        if (data.session) {
          window.location.href = nextPath;
        } else {
          setSuccessMsg(
            "Đăng ký thành công! Vui lòng kiểm tra hộp thư email để bấm link xác nhận trước khi đăng nhập."
          );
          setMode("login");
        }
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setErrorMsg(null);
    setSuccessMsg(null);
    setGoogleLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });

      if (error) {
        setErrorMsg(
          `Không thể mở đăng nhập Google (${error.message}). Bạn có thể dùng Email & Mật khẩu bên dưới.`
        );
        setGoogleLoading(false);
      }
    } catch {
      setErrorMsg("Có lỗi xảy ra khi kết nối Google OAuth.");
      setGoogleLoading(false);
    }
  }

  return (
    <div className="bento-card w-full max-w-md p-7 sm:p-8">
      <div className="mb-6">
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
          <Sparkles className="h-3.5 w-3.5" />
          Tặng ngay 5 lượt AI miễn phí khi tạo tài khoản
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
          {mode === "login"
            ? "Đăng nhập Giáo viên"
            : mode === "register"
              ? "Tạo tài khoản LớpHọcSố"
              : "Khôi phục mật khẩu"}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          {mode === "forgot"
            ? "Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu mới"
            : "Soạn ma trận đề 7991/TT27, quản lý lớp & dạy học tương tác"}
        </p>
      </div>

      {/* Tab chuyển Đăng nhập / Đăng ký */}
      {mode !== "forgot" ? (
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-zinc-100 p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => switchMode("login")}
            className={`rounded-lg py-2 transition ${
              mode === "login"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-500 hover:text-zinc-900"
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => switchMode("register")}
            className={`rounded-lg py-2 transition ${
              mode === "register"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-500 hover:text-zinc-900"
            }`}
          >
            Đăng ký mới
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => switchMode("login")}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại đăng nhập
        </button>
      )}

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="mb-4 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm text-teal-800">
          {successMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "register" && (
          <div>
            <label
              htmlFor="fullName"
              className="mb-1.5 block text-xs font-semibold text-zinc-700"
            >
              Họ và tên giáo viên
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                id="fullName"
                type="text"
                required
                placeholder="VD: Nguyễn Thị Minh Anh"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white py-2.5 pr-3 pl-10 text-sm text-zinc-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-xs font-semibold text-zinc-700"
          >
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="giaovien@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-white py-2.5 pr-3 pl-10 text-sm text-zinc-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
            />
          </div>
        </div>

        {mode !== "forgot" && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-zinc-700"
              >
                Mật khẩu
              </label>
              {mode === "login" && (
                <button
                  type="button"
                  onClick={() => switchMode("forgot")}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline"
                >
                  Quên mật khẩu?
                </button>
              )}
            </div>
            <PasswordInput
              id="password"
              value={password}
              onChange={setPassword}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading || googleLoading}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === "login"
            ? "Đăng nhập"
            : mode === "register"
              ? "Tạo tài khoản miễn phí"
              : "Gửi link đặt lại mật khẩu"}
        </button>
      </form>

      {mode !== "forgot" && (
        <>
          <div className="my-5 flex items-center gap-3 text-xs text-zinc-400">
            <div className="h-px flex-1 bg-zinc-200" />
            <span>hoặc</span>
            <div className="h-px flex-1 bg-zinc-200" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading || googleLoading}
            className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {googleLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            Tiếp tục với Google
          </button>
        </>
      )}
    </div>
  );
}
