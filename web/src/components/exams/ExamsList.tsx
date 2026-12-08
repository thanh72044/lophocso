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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Đề thi &amp; Ma trận chuẩn mới
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Quản lý Ma trận, Bản Đặc tả theo Công văn 7991 (THCS/THPT) và Thông
            tư 27 (Tiểu học).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Về trang chủ
          </Link>

          <Link
            href="/exams/matrix"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Tạo từ mẫu
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Bộ lọc */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên đề, môn học, khối lớp..."
            className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-9 text-sm text-slate-800 outline-none focus:border-indigo-500"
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
              onClick={() => setStandardFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 transition ${
                standardFilter === tab.id
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Danh sách */}
      {filtered.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileSpreadsheet className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {exams.length === 0
              ? "Chưa có Ma trận / Đề thi nào"
              : "Không tìm thấy đề thi phù hợp"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Bấm nút &ldquo;Dựng Ma trận &amp; Đề mới&rdquo; để tạo nhanh khung
            đề chuẩn 10,00 điểm trong vài giây.
          </p>
          <Link
            href="/exams/matrix"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Tạo Ma trận đầu tiên
          </Link>
        </section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((exam) => {
            const isExactTen = Math.round(Number(exam.total_points) * 100) === 1000;
            return (
              <div
                key={exam.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                      {exam.standard_type === "tt27" ? "TT 27" : "CV 7991"}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isExactTen
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {formatScoreVi(Number(exam.total_points))} điểm
                    </span>
                  </div>

                  <h2 className="mt-3 line-clamp-2 text-base font-bold text-slate-900">
                    {exam.title}
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    {[exam.subject, exam.grade].filter(Boolean).join(" • ") ||
                      "Chưa ghi môn / khối"}
                  </p>

                  <div className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    {exam.duration_minutes} phút
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/exams/matrix?examId=${exam.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Mở &amp; chỉnh
                    </Link>
                    <Link href={`/exams/matrix?copyFrom=${encodeURIComponent(exam.id)}`} title="Tạo bản nháp mới từ hồ sơ ma trận; giữ nguyên bản gốc, chưa sao chép câu hỏi/đáp án" className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"><Copy className="h-3.5 w-3.5" />Tạo bản sao</Link>
                    <span
                      title="Sẽ mở ở Bước 1.4 – 1.5"
                      className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-400"
                    >
                      <Lock className="h-3 w-3" />
                      Soạn câu hỏi
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(exam)}
                    title="Xóa đề thi"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

