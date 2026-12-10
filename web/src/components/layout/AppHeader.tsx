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

const navigation = [
  { href: "/dashboard", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/classes", label: "Lớp học", icon: Users },
  { href: "/exams", label: "Đề thi & Ma trận", icon: FileSpreadsheet },
] as const;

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
    <header className="app-header sticky top-0 z-20 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
        <Link
          href="/dashboard"
          className="flex shrink-0 items-center gap-2.5 text-zinc-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
            <BookOpenCheck aria-hidden="true" className="h-4.5 w-4.5" />
          </span>
          <span className="text-lg font-bold tracking-tight">
            LớpHọcSố<span className="text-teal-600">.</span>
          </span>
        </Link>

        <nav
          aria-label="Điều hướng chính"
          className="order-3 grid w-full grid-cols-3 gap-1 border-t border-zinc-100 pt-1.5 lg:order-none lg:flex lg:w-auto lg:border-0 lg:pt-0"
        >
          {navigation.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              aria-current={activePath === href ? "page" : undefined}
              href={href}
              className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors sm:px-3.5 sm:text-sm ${
                activePath === href
                  ? "bg-teal-50 text-teal-800"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              }`}
            >
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>

        <div className="flex min-w-0 items-center gap-2.5 text-xs">
          <div
            className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold sm:inline-flex ${
              isAdmin
                ? "bg-teal-50 text-teal-800"
                : plan === "pro"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-700"
            }`}
          >
            <Crown aria-hidden="true" className="h-3.5 w-3.5" />
            {isAdmin ? "Quản trị viên" : plan === "pro" ? "Gói Pro" : "Miễn phí"}
          </div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-1 font-semibold text-orange-700"
            title={isAdmin ? "Quản trị viên có toàn quyền" : "Lượt AI còn lại"}
          >
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            {isAdmin ? "AI không giới hạn" : `${aiCredits} lượt AI`}
          </span>
          <span
            className="hidden max-w-40 truncate font-medium text-zinc-700 xl:inline"
            title={displayName}
          >
            {displayName}
          </span>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
