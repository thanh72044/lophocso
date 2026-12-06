import Link from "next/link";
import {
  BookOpenCheck,
  FileSpreadsheet,
  Gamepad2,
  ClipboardCheck,
  Award,
  ArrowRight,
  Sparkles,
} from "lucide-react";

const FEATURES = [
  {
    icon: FileSpreadsheet,
    title: "Ma trận & Trộn đề 7991 / TT27",
    description:
      "Hỗ trợ đủ 4 dạng câu hỏi (ABCD, Đúng/Sai 4 ý, Trả lời ngắn, Tự luận), tự cân tròn 10 điểm và xuất Word (.docx) chuẩn.",
  },
  {
    icon: Gamepad2,
    title: "Ôn bài Tivi & Game QR tại lớp",
    description:
      "Lớp cấm điện thoại có Vòng quay gọi tên & chia Tổ; lớp có điện thoại quét QR thi đua trắc nghiệm Realtime.",
  },
  {
    icon: ClipboardCheck,
    title: "Giao đề Online tự chấm điểm",
    description:
      "Chấm tự động cả dạng Đúng/Sai 4 ý lũy tiến và Trả lời ngắn, thống kê Top 5 câu cả lớp hay sai nhất.",
  },
  {
    icon: Award,
    title: "Sao thi đua & Phiếu gửi Zalo",
    description:
      "Chấm điểm phát biểu 1 chạm ngay trên lớp, tổng hợp nhận xét cá nhân gửi nhanh cho phụ huynh.",
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-lg font-bold text-slate-900"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <BookOpenCheck className="h-5 w-5" />
            </span>
            <span>LớpHọcSố</span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Đăng nhập
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              Vào Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              Trợ lý Giáo viên 4-trong-1 • Chuẩn Công văn 7991 &amp; Thông tư 27
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Soạn ma trận, trộn đề Word &amp; dạy học tương tác trong vài phút
            </h1>
            <p className="mt-4 text-base text-slate-600 sm:text-lg">
              Thiết kế riêng cho giáo viên Tiểu học, THCS và THPT Việt Nam. Dựng
              ma trận tròn 10 điểm bằng thuật toán chuẩn, AI hỗ trợ sinh câu hỏi
              tương tự và biến ngay đề thi thành trò chơi trên lớp.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                Bắt đầu miễn phí (5 lượt AI)
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Mở Bảng điều khiển
              </Link>
            </div>
          </div>

          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="font-semibold text-slate-900">{item.title}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        LớpHọcSố — Công cụ hỗ trợ giáo viên soạn đề &amp; tổ chức lớp học tương
        tác
      </footer>
    </div>
  );
}
