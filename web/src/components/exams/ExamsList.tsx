"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { formatScoreVi } from "@/lib/exams/matrix";
import {
  FileSpreadsheet,
  Plus,
  Pencil,
  Trash2,
  Search,
  Clock,
  Lock,
  ArrowLeft,
  AlertCircle,
  Copy,
} from "lucide-react";

export interface ExamListItem {
  id: string;
  title: string;
  subject: string | null;
  grade: string | null;
  standard_type: string;
  duration_minutes: number;
  total_points: number;
  updated_at: string;
}

interface ExamsListProps {
  initialExams: ExamListItem[];
}

export function ExamsList({ initialExams }: ExamsListProps) {
  const supabase = useMemo(() => createClient(), []);
  const [exams, setExams] = useState<ExamListItem[]>(initialExams);
  const [searchQuery, setSearchQuery] = useState("");
  const [standardFilter, setStandardFilter] = useState<
    "ALL" | "cv7991" | "tt27"
  >("ALL");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      const matchStd =
        standardFilter === "ALL" || exam.standard_type === standardFilter;
      const matchQ =
        !q ||
        exam.title.toLowerCase().includes(q) ||
        (exam.subject ?? "").toLowerCase().includes(q) ||
        (exam.grade ?? "").toLowerCase().includes(q);
      return matchStd && matchQ;
    });
  }, [exams, searchQuery, standardFilter]);

  async function handleDelete(exam: ExamListItem) {
    setErrorMsg(null);
    const ok = window.confirm(
      `Xóa đề thi "${exam.title}" và toàn bộ ma trận/câu hỏi đi kèm?`
    );
    if (!ok) return;

    const { error } = await supabase.from("exams").delete().eq("id", exam.id);
    if (error) {
      setErrorMsg("Không xóa được đề thi: " + error.message);
      return;
    }

    setExams((prev) => prev.filter((item) => item.id !== exam.id));
  }

  return (
    <div className="min-w-0 space-y-6">
      <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-chalk-700 hover:underline"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Về trang chủ</Link>
      <div className="flex flex-wrap items-end justify-between gap-5 border-b border-paper-300 pb-7">
        <div>
          <p className="desk-kicker mb-3">Bàn soạn giáo viên / Thư mục cá nhân</p>
          <h1 className="desk-title">Hồ sơ của thầy cô</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">Ma trận &amp; Bản đặc tả đã lưu, sẵn sàng để tiếp tục soạn hoặc tạo bản sao cho lần kiểm tra tới.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/exams/matrix"
            className="desk-button desk-button-primary"
          >
            <Plus className="h-4 w-4" />
            Mở khung mới
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Bộ lọc */}
      <section aria-label="Tìm và lọc hồ sơ" className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full min-w-0 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            aria-label="Tìm hồ sơ theo tên, môn học hoặc khối lớp"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên đề, môn học, khối lớp..."
            className="min-h-11 w-full rounded-md border border-paper-300 bg-paper-50 py-2 pr-3 pl-9 text-sm text-slate-800 placeholder:text-slate-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          {(
            [
              { id: "ALL", label: `Tất cả (${exams.length})` },
              { id: "cv7991", label: "CV 7991 (THCS/THPT)" },
              { id: "tt27", label: "Thông tư 27 (Tiểu học)" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={standardFilter === tab.id}
              onClick={() => setStandardFilter(tab.id)}
              className="desk-mode text-xs"
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Danh sách */}
      {filtered.length === 0 ? (
        <section className="border-y border-paper-300 bg-paper-50 px-5 py-14 text-center">
          <FileSpreadsheet aria-hidden="true" className="mx-auto h-10 w-10 text-chalk-600" strokeWidth={1.25} />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {exams.length === 0
              ? "Chưa có Ma trận / Đề thi nào"
              : "Không tìm thấy đề thi phù hợp"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
            {exams.length === 0 ? "Mở khung theo cấp học rồi điền nội dung. Không cần kẻ bảng lại và không tốn lượt AI." : "Thử từ khóa khác hoặc chọn lại bộ lọc để xem hồ sơ đã lưu."}
          </p>
          <Link
            href="/exams/matrix"
            className="desk-button desk-button-primary mt-5"
          >
            <Plus className="h-4 w-4" />
            Tạo Ma trận đầu tiên
          </Link>
        </section>
      ) : (
        <section aria-label="Hồ sơ đã lưu" className="border border-paper-300 bg-paper-50">
          <div className="flex flex-wrap justify-between gap-2 border-b border-paper-300 px-5 py-3 text-xs text-slate-600"><span>{filtered.length} hồ sơ</span><span>Cập nhật gần nhất ở trên</span></div>
          <ul className="divide-y divide-paper-300">
            {filtered.map((exam) => <li key={exam.id} className="flex min-w-0 flex-wrap items-center gap-4 p-5 sm:p-6">
              <span aria-hidden="true" className="hidden h-14 w-11 shrink-0 items-center justify-center border border-paper-300 bg-white text-chalk-600 sm:flex"><FileSpreadsheet className="h-5 w-5" strokeWidth={1.25} /></span>
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-xs font-semibold text-chalk-600">{exam.standard_type === "tt27" ? "TT 27 · Tiểu học" : "CV 7991 · THCS / THPT"}</p>
                <h2 className="mt-1.5 text-base font-semibold text-chalk-950"><Link href={`/exams/matrix?examId=${exam.id}`} className="break-words hover:underline">{exam.title}</Link></h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span>{[exam.subject, exam.grade].filter(Boolean).join(" · ") || "Chưa ghi môn / khối"}</span>
                  <span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="h-3.5 w-3.5" />{exam.duration_minutes} phút</span>
                  <span>{formatScoreVi(Number(exam.total_points))} điểm</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/exams/matrix?examId=${exam.id}`} className="desk-button text-xs"><Pencil aria-hidden="true" className="h-3.5 w-3.5" />Mở &amp; chỉnh</Link>
                <Link href={`/exams/matrix?copyFrom=${encodeURIComponent(exam.id)}`} title="Tạo bản nháp mới từ hồ sơ ma trận; giữ nguyên bản gốc, chưa sao chép câu hỏi/đáp án" className="desk-button text-xs"><Copy aria-hidden="true" className="h-3.5 w-3.5" />Tạo bản sao</Link>
                <button type="button" onClick={() => handleDelete(exam)} aria-label={`Xóa hồ sơ ${exam.title}`} title="Xóa đề thi" className="inline-flex h-11 w-11 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"><Trash2 aria-hidden="true" className="h-4 w-4" /></button>
              </div>
            </li>)}
          </ul>
        </section>
      )}
      <p className="flex items-start gap-2 text-xs leading-5 text-slate-600"><Lock aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />Soạn câu hỏi và trộn đề sẽ được bổ sung ở bước tiếp theo. Khung hiện tại là mẫu tham khảo, vẫn cần thầy cô duyệt chuyên môn.</p>
    </div>
  );
}

