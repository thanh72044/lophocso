import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Gamepad2,
  Sparkles,
  Users,
} from "lucide-react";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#f7f8fa] text-zinc-900">
      {/* Navbar kính mờ tối giản */}
      <header className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-zinc-900"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
              <BookOpenCheck className="h-5 w-5" />
            </span>
            <span>
              LớpHọcSố<span className="text-teal-600">.</span>
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-xl px-3.5 py-2 text-sm font-semibold text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
            >
              Đăng nhập
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-zinc-800"
            >
              Mở không gian làm việc
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero tối giản kiểu Apple / Notion */}
        <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-72 max-w-3xl rounded-full bg-teal-400/10 blur-3xl"
          />
          <div className="relative mx-auto max-w-5xl px-4 py-16 text-center sm:px-6 sm:py-24">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/90 px-3.5 py-1 text-xs font-semibold text-teal-800">
              <Sparkles className="h-3.5 w-3.5 text-teal-600" />
              Trợ lý Giáo viên 4-trong-1 · Chuẩn Công văn 7991 &amp; Thông tư 27
            </div>

            <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight text-zinc-950 sm:text-5xl lg:text-[3.35rem] lg:leading-[1.12]">
              Soạn ma trận, trộn đề Word &amp; dạy học tương tác{" "}
              <span className="text-teal-600">trong một bàn làm việc</span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg">
              Thiết kế riêng cho giáo viên Tiểu học, THCS và THPT Việt Nam.
              Điền Ma trận &amp; Bản đặc tả trực tiếp trên tài liệu, quản lý lớp
              trong 5 giây và sẵn sàng cho Game ôn bài &amp; Thi Online.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/login"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-zinc-800"
              >
                Bắt đầu miễn phí (tặng 5 lượt AI)
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-6 py-3 text-sm font-semibold text-zinc-800 transition hover:border-zinc-300 hover:bg-zinc-50"
              >
                Vào Bảng điều khiển
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-teal-600" />
                Dựng Ma trận &amp; Xuất Word 0đ AI
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-teal-600" />
                Hỗ trợ đủ 4 dạng câu CV 7991 &amp; 3 mức TT 27
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-teal-600" />
                Import danh sách học sinh từ Excel 5 giây
              </span>
            </div>
          </div>
        </section>

        {/* Lưới Bento giới thiệu 4 phân hệ */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="desk-kicker">Kiến trúc 4 trong 1</p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
                Một tài khoản — giải quyết trọn quy trình giảng dạy
              </h2>
            </div>
            <span className="text-xs font-medium text-zinc-500">
              Không quảng cáo · Dữ liệu tách biệt theo tài khoản giáo viên
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-6">
            {/* Bento nổi bật lớn (chiếm 4 cột) */}
            <article className="bento-card flex flex-col justify-between p-6 md:col-span-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <FileSpreadsheet className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                    Sẵn sàng sử dụng
                  </span>
                </div>
                <h3 className="mt-4 text-xl font-bold tracking-tight text-zinc-900">
                  Ma trận, Bản đặc tả &amp; Trộn đề chuẩn mới
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-600">
                  Mở khung dựng sẵn theo cấp học, điền nội dung trực tiếp trên
                  tài liệu với 4 dạng câu hỏi (Trắc nghiệm A/B/C/D, Đúng/Sai 4
                  ý, Trả lời ngắn, Tự luận), tự cân điểm và xuất file Word A4
                  sạch đẹp.
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2 text-xs font-medium">
                {[
                  "CV 7991 (THCS/THPT)",
                  "Thông tư 27 (Tiểu học)",
                  "Tùy biến biểu mẫu",
                  "Xuất .docx chỉnh sửa được",
                ].map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg border border-zinc-200 bg-[#f7f8fa] px-2.5 py-1 text-zinc-700"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </article>

            {/* Bento Lớp học (chiếm 2 cột) */}
            <article className="bento-card flex flex-col justify-between bg-zinc-900 p-6 text-white md:col-span-2">
              <div>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                  <Users className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-lg font-bold tracking-tight">
                  Lớp học &amp; Import Excel 5 giây
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  Tải file `.xlsx`/`.csv` từ SMAS/VnEdu hoặc dán cột họ tên để
                  tạo lớp, chia Tổ linh hoạt chỉ trong một chạm.
                </p>
              </div>
              <Link
                href="/login"
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300 hover:text-teal-200"
              >
                Tạo lớp đầu tiên <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </article>

            {/* 3 Bento card hàng dưới */}
            <article className="bento-card p-6 md:col-span-2">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                <Gamepad2 className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-bold text-zinc-900">
                Ôn bài Tivi &amp; Game QR
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                Lớp cấm điện thoại có Vòng quay gọi tên &amp; chia Tổ; lớp có
                điện thoại quét QR thi đua Realtime.
              </p>
            </article>

            <article className="bento-card p-6 md:col-span-2">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <ClipboardCheck className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-bold text-zinc-900">
                Thi Online tự chấm điểm
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                Chấm tự động cả dạng Đúng/Sai 4 ý lũy tiến và Trả lời ngắn,
                thống kê Top 5 câu cả lớp hay sai nhất.
              </p>
            </article>

            <article className="bento-card p-6 md:col-span-2">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-800">
                <Award className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-bold text-zinc-900">
                Sao thi đua &amp; Phiếu Zalo
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                Chấm sao phát biểu 1 chạm ngay trên lớp, tổng hợp phiếu nhận xét
                gửi nhanh cho phụ huynh.
              </p>
            </article>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200/80 bg-white py-6 text-center text-xs text-zinc-500">
        LớpHọcSố — Không gian soạn đề chuẩn mới &amp; quản lý lớp học dành cho
        giáo viên Việt Nam
      </footer>
    </div>
  );
}
