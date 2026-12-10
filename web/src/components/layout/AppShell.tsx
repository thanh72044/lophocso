"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Award,
  BookOpenCheck,
  Crown,
  FileSpreadsheet,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  Users,
  X,
} from "lucide-react";

export interface AppShellProps {
  fullName: string;
  email: string;
  role?: "teacher" | "admin";
  plan: "free" | "pro";
  aiCredits: number;
  activePath: "/dashboard" | "/classes" | "/exams";
  pageTitle?: string;
  /** Focus Mode: tự ẩn sidebar mặc định (dùng cho trang Soạn Ma trận để bảng rộng tối đa) */
  focusMode?: boolean;
  children: ReactNode;
}

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/classes", label: "Lớp học & Học sinh", icon: Users },
  { href: "/exams", label: "Đề thi & Ma trận", icon: FileSpreadsheet },
] as const;

const UPCOMING_NAV = [
  { label: "Game Live & Tivi", stage: "GĐ 2", icon: Gamepad2 },
  { label: "Thi đua & Phụ huynh", stage: "GĐ 3", icon: Award },
] as const;

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.trim() || "GV";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AppShell({
  fullName,
  email,
  role = "teacher",
  plan,
  aiCredits,
  activePath,
  pageTitle,
  focusMode = false,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const displayName = fullName.trim() || email || "Giáo viên";
  const initials = getInitials(fullName, email);
  const isAdmin = role === "admin";

  const sidebarContent = (isCompact: boolean, closeDrawer?: () => void) => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div className="p-3.5">
        {/* Brand */}
        <div
          className={`flex items-center ${isCompact ? "justify-center" : "justify-between"} px-1.5 py-1`}
        >
          <Link
            href="/dashboard"
            onClick={closeDrawer}
            className="flex items-center gap-2.5 text-zinc-900"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
              <BookOpenCheck aria-hidden="true" className="h-4.5 w-4.5" />
            </span>
            {!isCompact && (
              <span className="text-lg font-bold tracking-tight">
                LớpHọcSố<span className="text-teal-600">.</span>
              </span>
            )}
          </Link>
          {closeDrawer && (
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Đóng thanh điều hướng"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Nút tạo nhanh nổi bật */}
        <div className="mt-4">
          <Link
            href="/exams/matrix"
            onClick={closeDrawer}
            title="Dựng Ma trận mới"
            className={`flex min-h-10 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 ${
              isCompact ? "px-0" : ""
            }`}
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!isCompact && <span>Dựng Ma trận mới</span>}
          </Link>
        </div>

        {/* Menu chính */}
        <div className="mt-6">
          {!isCompact && (
            <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
              Không gian làm việc
            </p>
          )}
          <nav aria-label="Điều hướng chính" className="space-y-1">
            {PRIMARY_NAV.map(({ href, label, icon: Icon }) => {
              const active = activePath === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={closeDrawer}
                  aria-current={active ? "page" : undefined}
                  title={isCompact ? label : undefined}
                  className={`flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    isCompact ? "justify-center px-0" : ""
                  } ${
                    active
                      ? "bg-teal-50 font-semibold text-teal-800"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 ${active ? "text-teal-600" : "text-zinc-400"}`}
                  />
                  {!isCompact && <span className="truncate">{label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Nhóm tính năng sắp ra mắt */}
        {!isCompact && (
          <div className="mt-6">
            <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
              Lộ trình tiếp theo
            </p>
            <div className="space-y-1">
              {UPCOMING_NAV.map(({ label, stage, icon: Icon }) => (
                <div
                  key={label}
                  className="flex min-h-9 items-center justify-between rounded-xl px-3 py-1.5 text-xs text-zinc-400"
                >
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
                    {stage}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Đáy Sidebar: Gói cước + Lượt AI + Hồ sơ */}
      <div className="border-t border-zinc-100 p-3.5">
        {!isCompact && (
          <div className="mb-3 rounded-xl border border-zinc-200/80 bg-[#f7f8fa] p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-800">
                <Crown
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 ${
                    isAdmin
                      ? "text-teal-600"
                      : plan === "pro"
                        ? "text-orange-500"
                        : "text-zinc-400"
                  }`}
                />
                {isAdmin
                  ? "Quản trị viên"
                  : plan === "pro"
                    ? "Gói Pro"
                    : "Gói Miễn phí"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
                <Sparkles aria-hidden="true" className="h-3 w-3" />
                {isAdmin ? "Vô hạn" : `${aiCredits} AI`}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-4 text-zinc-500">
              {isAdmin || plan === "pro"
                ? "Mở khóa đầy đủ lớp học và xuất đề sạch."
                : "1 lớp · 20 HS · 2 mã đề · 5 lượt AI dùng thử."}
            </p>
          </div>
        )}

        <div
          className={`flex items-center ${isCompact ? "flex-col gap-2" : "justify-between gap-2"}`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-600/10 text-xs font-bold text-teal-800">
              {initials}
            </span>
            {!isCompact && (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-900">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-zinc-500">{email}</p>
              </div>
            )}
          </div>

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="app-shell flex min-h-screen bg-[#f7f8fa] text-zinc-900">
      {/* Desktop Sidebar (ẩn mặc định khi focusMode = true) */}
      {!focusMode && (
        <aside
          className={`sticky top-0 hidden h-screen shrink-0 border-r border-zinc-200/80 bg-white transition-[width] duration-200 lg:block ${
            collapsed ? "w-[74px]" : "w-64"
          }`}
        >
          {sidebarContent(collapsed)}
        </aside>
      )}

      {/* Mobile / Focus-Mode Slide-over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-zinc-950/35 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full w-72 max-w-[85vw] border-r border-zinc-200 bg-white shadow-2xl">
            {sidebarContent(false, () => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Vùng nội dung chính */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar mảnh kiểu kính mờ */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-zinc-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {focusMode ? (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100"
              >
                <Menu className="h-4 w-4" />
                <span>Menu</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Mở thanh điều hướng"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 hover:bg-zinc-100 lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCollapsed((prev) => !prev)}
                  aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
                  title={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
                  className="hidden h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 lg:inline-flex"
                >
                  {collapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </button>
              </>
            )}

            {focusMode && (
              <Link
                href="/dashboard"
                className="hidden items-center gap-2 text-sm font-bold text-zinc-900 sm:inline-flex"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-600 text-white">
                  <BookOpenCheck className="h-4 w-4" />
                </span>
                <span>
                  LớpHọcSố<span className="text-teal-600">.</span>
                </span>
              </Link>
            )}

            {pageTitle && (
              <span className="truncate text-sm font-semibold text-zinc-800">
                {focusMode ? `/ ${pageTitle}` : pageTitle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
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
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 font-semibold text-orange-700">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{isAdmin ? "AI không giới hạn" : `${aiCredits} lượt AI`}</span>
            </span>
          </div>
        </header>

        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}

