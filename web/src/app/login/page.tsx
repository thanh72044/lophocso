import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  FileSpreadsheet,
  Users,
} from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";

export default function LoginPage() {
  return (
    <div className="grid min-h-screen bg-[#f7f8fa] lg:grid-cols-12">
      {/* Cột trái giới thiệu thương hiệu (desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-zinc-950 p-10 text-white lg:col-span-5 lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-teal-500/20 blur-3xl"
        />
        <div className="relative">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500 text-zinc-950">
              <BookOpenCheck className="h-5 w-5" />
            </span>
            <span>
              LớpHọcSố<span className="text-teal-400">.</span>
            </span>
          </Link>

          <h2 className="mt-12 text-3xl font-bold leading-tight tracking-tight">
            Bàn làm việc gọn gàng cho mọi tiết dạy và kỳ kiểm tra.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            Mọi lớp học, ma trận đề thi và hồ sơ giảng dạy của thầy cô được lưu
            riêng tư, đồng bộ sẵn sàng in Word bất cứ lúc nào.
          </p>

          <div className="mt-8 space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
              <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-teal-400" />
              <div>
                <p className="text-sm font-semibold">
                  Ma trận &amp; Đặc tả chuẩn CV 7991 / TT 27
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Điền trực tiếp trên khung tài liệu, xuất Word A4 dọc/ngang
                  không tốn lượt AI.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
              <Users className="mt-0.5 h-5 w-5 shrink-0 text-teal-400" />
              <div>
                <p className="text-sm font-semibold">
                  Import danh sách lớp từ Excel trong 5 giây
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Tự nhận diện cột Họ đệm + Tên, tùy chọn chia Tổ 1–4 linh hoạt.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-zinc-400">
          <CheckCircle2 className="h-4 w-4 text-teal-400" />
          Bảo mật dữ liệu tách biệt theo tài khoản giáo viên
        </div>
      </aside>

      {/* Cột phải: Form đăng nhập */}
      <div className="flex flex-col lg:col-span-7">
        <header className="flex h-16 items-center justify-between px-4 sm:px-8">
          <Link
            href="/"
            className="flex items-center gap-2 font-bold text-zinc-900 lg:invisible"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white">
              <BookOpenCheck className="h-4 w-4" />
            </span>
            <span>
              LớpHọcSố<span className="text-teal-600">.</span>
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 transition hover:text-zinc-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Trang chủ
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-8">
          <Suspense
            fallback={
              <div className="bento-card h-96 w-full max-w-md animate-pulse p-7" />
            }
          >
            <LoginForm />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
