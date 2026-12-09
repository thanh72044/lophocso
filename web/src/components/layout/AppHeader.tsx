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
    <header className="app-header sticky top-0 z-20 border-b border-paper-300 bg-paper-50">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5 text-chalk-900">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-chalk-800 text-paper-50">
            <BookOpenCheck aria-hidden="true" className="h-5 w-5" />
          </span>
          <span className="font-editorial text-xl font-bold tracking-tight">LớpHọcSố<span className="text-ochre-800">.</span></span>
        </Link>

        <nav aria-label="Điều hướng chính" className="order-3 grid w-full grid-cols-3 border-t border-paper-200 pt-1 lg:order-none lg:flex lg:w-auto lg:gap-1 lg:border-0 lg:pt-0">
          {navigation.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={activePath === href ? "page" : undefined}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 border-b-2 px-1 py-2 text-xs font-semibold transition-colors sm:px-3 sm:text-sm ${activePath === href ? "border-chalk-700 text-chalk-800" : "border-transparent text-slate-600 hover:border-paper-300 hover:text-chalk-800"}`}>
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />{label}
            </Link>
          ))}
        </nav>

        <div className="flex min-w-0 items-center gap-3 text-xs">
          <div className="hidden items-center gap-1.5 border-r border-paper-300 pr-3 font-semibold text-chalk-700 sm:inline-flex">
            <Crown aria-hidden="true" className="h-3.5 w-3.5" />
            {isAdmin ? "Quản trị viên" : plan === "pro" ? "Gói Pro" : "Miễn phí"}
          </div>
          <span className="inline-flex items-center gap-1.5 font-semibold text-ochre-800" title={isAdmin ? "Quản trị viên có toàn quyền" : "Lượt AI còn lại"}>
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            {isAdmin ? "AI không giới hạn" : `${aiCredits} lượt AI`}
          </span>
          <span className="hidden max-w-40 truncate font-medium text-slate-700 xl:inline" title={displayName}>{displayName}</span>
          <form action="/auth/signout" method="post">
            <button type="submit" aria-label="Đăng xuất" title="Đăng xuất" className="inline-flex h-11 w-11 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-paper-200 hover:text-chalk-900">
              <LogOut aria-hidden="true" className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

