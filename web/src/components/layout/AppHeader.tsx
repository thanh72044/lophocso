import Link from "next/link";
import {
  BookOpenCheck,
  Sparkles,
  Crown,
  LogOut,
  LayoutDashboard,
  Users,
  FileSpreadsheet,
} from "lucide-react";

interface AppHeaderProps {
  fullName: string;
  email: string;
  role?: "teacher" | "admin";
  plan: "free" | "pro";
  aiCredits: number;
  activePath?: "/dashboard" | "/classes" | "/exams";
}

export function AppHeader({
  fullName,
  email,
  role = "teacher",
  plan,
  aiCredits,
  activePath = "/dashboard",
}: AppHeaderProps) {
  const displayName = fullName.trim() || email || "Giáo viên";
  const isAdmin = role === "admin";

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 font-bold text-slate-900"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <BookOpenCheck className="h-4 w-4" />
            </span>
            <span>LớpHọcSố</span>
          </Link>

          <nav className="hidden items-center gap-1 text-sm font-medium sm:flex">
            <Link
              href="/dashboard"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                activePath === "/dashboard"
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <LayoutDashboard className="h-4 w-4" />
              Tổng quan
            </Link>
            <Link
              href="/classes"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                activePath === "/classes"
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Users className="h-4 w-4" />
              Lớp học
            </Link>
            <Link
              href="/exams"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                activePath === "/exams"
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Đề thi &amp; Ma trận
            </Link>
          </nav>
        </div>

        {/* Thanh trạng thái gói cước, lượt AI & tài khoản */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              isAdmin
                ? "bg-emerald-100 text-emerald-800"
                : plan === "pro"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-100 text-slate-700"
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            {isAdmin ? "Admin • Full Access" : plan === "pro" ? "Gói Pro" : "Gói Miễn phí"}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isAdmin ? "Không giới hạn AI" : `${aiCredits} lượt AI`}</span>
          </div>

          <span className="hidden text-sm font-medium text-slate-700 md:inline">
            {displayName}
          </span>

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              title="Đăng xuất"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </form>
        </div>
      </div>

      {/* Thanh điều hướng nhanh trên màn hình nhỏ */}
      <nav className="flex items-center gap-1 border-t border-slate-100 px-4 py-2 text-xs font-medium sm:hidden">
        <Link
          href="/dashboard"
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
            activePath === "/dashboard"
              ? "bg-indigo-50 text-indigo-700"
              : "text-slate-600"
          }`}
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
          Tổng quan
        </Link>
        <Link
          href="/classes"
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
            activePath === "/classes"
              ? "bg-indigo-50 text-indigo-700"
              : "text-slate-600"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Lớp học
        </Link>
        <Link
          href="/exams"
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
            activePath === "/exams"
              ? "bg-indigo-50 text-indigo-700"
              : "text-slate-600"
          }`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Đề thi &amp; Ma trận
        </Link>
      </nav>
    </header>
  );
}

