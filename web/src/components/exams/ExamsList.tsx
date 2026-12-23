"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { formatScoreVi } from "@/lib/exams/matrix";
import type { TeacherClassOption } from "@/lib/profile/teachingDefaults";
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
  Gamepad2,
  Globe,
  Sparkles,
  Tv,
  Users,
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
  linked_class_id?: string | null;
  linked_class_name?: string | null;
  question_count?: number;
}

interface ExamsListProps {
  userId?: string;
  initialExams: ExamListItem[];
  classes?: readonly TeacherClassOption[];
}

export function ExamsList({
  userId,
  initialExams,
  classes = [],
}: ExamsListProps) {
  const supabase = useMemo(() => createClient(), []);
  const [exams, setExams] = useState<ExamListItem[]>(initialExams);
  const [searchQuery, setSearchQuery] = useState("");
  const [standardFilter, setStandardFilter] = useState<
    "ALL" | "cv7991" | "tt27"
  >("ALL");
  const [classFilter, setClassFilter] = useState<string>("ALL");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const classFilterOptions = useMemo(() => {
    const byKey = new Map<string, { key: string; label: string }>();
    for (const cls of classes) {
      byKey.set(cls.id, {
        key: cls.id,
        label: cls.grade ? `${cls.name} (${cls.grade})` : cls.name,
      });
    }
    for (const exam of exams) {
      if (exam.linked_class_name) {
        const key = exam.linked_class_id || `name:${exam.linked_class_name}`;
        if (!byKey.has(key)) {
          byKey.set(key, { key, label: exam.linked_class_name });
        }
      }
    }
    return Array.from(byKey.values());
  }, [classes, exams]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      const matchStd =
        standardFilter === "ALL" || exam.standard_type === standardFilter;
      const examClassKey = exam.linked_class_name
        ? exam.linked_class_id || `name:${exam.linked_class_name}`
        : "";
      const matchClass =
        classFilter === "ALL" ||
        (classFilter === "UNASSIGNED"
          ? !exam.linked_class_name
          : examClassKey === classFilter);
      const matchQ =
        !q ||
        exam.title.toLowerCase().includes(q) ||
        (exam.subject ?? "").toLowerCase().includes(q) ||
        (exam.grade ?? "").toLowerCase().includes(q) ||
        (exam.linked_class_name ?? "").toLowerCase().includes(q);
      return matchStd && matchClass && matchQ;
    });
  }, [exams, searchQuery, standardFilter, classFilter]);

  async function handleDelete(exam: ExamListItem) {
    setErrorMsg(null);
    const ok = window.confirm(
      `Xóa đề thi "${exam.title}" và toàn bộ ma trận/câu hỏi đi kèm?`
    );
    if (!ok) return;

    let query = supabase.from("exams").delete().eq("id", exam.id);
    if (userId) {
      query = query.eq("user_id", userId);
    }
    const { error } = await query;
    if (error) {
      setErrorMsg("Không xóa được đề thi: " + error.message);
      return;
    }

    setExams((prev) => prev.filter((item) => item.id !== exam.id));
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="desk-kicker">Thư mục cá nhân</p>
          <h1 className="desk-title mt-1">Hồ sơ Ma trận &amp; Đề thi</h1>
          <p className="mt-1.5 max-w-xl text-sm text-zinc-500">
            Quản lý các bản Ma trận &amp; Bản đặc tả đã lưu, tiếp tục chỉnh sửa
            hoặc tạo bản sao cho kỳ kiểm tra mới.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/dashboard" className="desk-button text-xs">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Về trang chủ
          </Link>
          <Link
            href="/exams/matrix"
            prefetch={false}
            className="desk-button desk-button-primary"
          >
            <Plus className="h-4 w-4" />
            Mở khung mới
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Bộ lọc Bento */}
      <section
        aria-label="Tìm và lọc hồ sơ"
        className="bento-card flex flex-wrap items-center justify-between gap-3 p-4"
      >
        <div className="relative w-full min-w-0 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            aria-label="Tìm hồ sơ theo tên, môn học hoặc khối lớp"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên đề, môn học, khối lớp..."
            className="min-h-10 w-full rounded-xl border border-zinc-200 bg-[#f7f8fa] py-2 pr-3 pl-10 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          {classFilterOptions.length > 0 && (
            <select
              aria-label="Lọc hồ sơ theo lớp"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="min-h-9 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
            >
              <option value="ALL">Tất cả lớp</option>
              {classFilterOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  Lớp {opt.label}
                </option>
              ))}
              <option value="UNASSIGNED">Dùng chung cả khối</option>
            </select>
          )}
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
        <section className="bento-card border-dashed px-6 py-14 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <FileSpreadsheet aria-hidden="true" className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-base font-bold text-zinc-900">
            {exams.length === 0
              ? "Chưa có Ma trận / Đề thi nào"
              : "Không tìm thấy đề thi phù hợp"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-zinc-500">
            {exams.length === 0
              ? "Mở khung theo cấp học rồi điền nội dung. Không cần kẻ bảng lại và không tốn lượt AI."
              : "Thử từ khóa khác hoặc chọn lại bộ lọc để xem hồ sơ đã lưu."}
          </p>
          <Link
            href="/exams/matrix"
            prefetch={false}
            className="desk-button desk-button-primary mt-5"
          >
            <Plus className="h-4 w-4" />
            Tạo Ma trận đầu tiên
          </Link>
        </section>
      ) : (
        <section aria-label="Hồ sơ đã lưu" className="bento-card overflow-hidden">
          <div className="flex flex-wrap justify-between gap-2 border-b border-zinc-100 bg-[#f7f8fa]/60 px-5 py-3 text-xs font-medium text-zinc-500">
            <span>{filtered.length} hồ sơ</span>
            <span>Cập nhật gần nhất ở trên</span>
          </div>
          <ul className="divide-y divide-zinc-100">
            {filtered.map((exam) => (
              <li
                key={exam.id}
                className="flex min-w-0 flex-wrap items-center gap-4 p-5 transition-colors hover:bg-[#f7f8fa]/60"
              >
                <span
                  aria-hidden="true"
                  className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 sm:flex"
                >
                  <FileSpreadsheet className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1 basis-52">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                      {exam.standard_type === "tt27"
                        ? "TT 27 · Tiểu học"
                        : "CV 7991 · THCS / THPT"}
                    </span>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700">
                      {formatScoreVi(Number(exam.total_points))} điểm
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        (exam.question_count ?? 0) > 0
                          ? "bg-orange-50 text-orange-700"
                          : "bg-zinc-100 text-zinc-500"
                      }`}
                    >
                      {exam.question_count ?? 0} câu hỏi
                    </span>
                    {exam.linked_class_name && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold text-white">
                        <Users aria-hidden="true" className="h-3 w-3 text-teal-400" />
                        Lớp {exam.linked_class_name}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1.5 text-base font-bold text-zinc-900">
                    <Link
                      href={`/exams/matrix?examId=${exam.id}`}
                      className="break-words hover:text-teal-700 hover:underline"
                    >
                      {exam.title}
                    </Link>
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                    <span>
                      {[exam.subject, exam.grade].filter(Boolean).join(" · ") ||
                        "Chưa ghi môn / khối"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                      {exam.duration_minutes} phút
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/exams/${exam.id}`}
                    className="desk-button desk-button-primary text-xs"
                  >
                    <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-teal-300" />
                    Câu hỏi &amp; AI
                  </Link>
                  {(exam.question_count ?? 0) > 0 && (
                    <>
                      <Link
                        href={`/play/${exam.id}/host`}
                        title="Chiếu câu hỏi lên Tivi kèm Vòng quay may mắn & Chia đội theo Tổ"
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
                      >
                        <Tv
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-amber-700"
                        />
                        Chiếu Tivi
                      </Link>
                      <Link
                        href={`/play/${exam.id}/live`}
                        title="Mở phòng Game Live quét QR / nhập PIN 6 số cho học sinh chơi trên điện thoại"
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-3 text-xs font-semibold text-violet-900 transition hover:bg-violet-100"
                      >
                        <Gamepad2
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-violet-700"
                        />
                        Game Live QR
                      </Link>
                      <Link
                        href={`/exams/${exam.id}/online`}
                        title="Giao đề thi Online về nhà qua link/QR, thống kê Top 5 câu sai nhiều nhất & xuất Excel"
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 text-xs font-semibold text-sky-900 transition hover:bg-sky-100"
                      >
                        <Globe
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-sky-700"
                        />
                        Thi Online
                      </Link>
                    </>
                  )}
                  <Link
                    href={`/exams/matrix?examId=${exam.id}`}
                    className="desk-button text-xs"
                  >
                    <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                    Sửa Ma trận
                  </Link>
                  <Link
                    href={`/exams/matrix?copyFrom=${encodeURIComponent(exam.id)}`}
                    title="Tạo bản nháp mới từ hồ sơ ma trận; giữ nguyên bản gốc, chưa sao chép câu hỏi/đáp án"
                    className="desk-button text-xs"
                  >
                    <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                    Tạo bản sao
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(exam)}
                    aria-label={`Xóa hồ sơ ${exam.title}`}
                    title="Xóa đề thi"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="flex items-start gap-2 text-xs leading-5 text-zinc-500">
        <Lock aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Mở mục Câu hỏi &amp; AI để soạn câu hỏi, trộn mã đề xuất file Word hoặc
        bấm Chiếu Tivi để ôn bài kèm Vòng quay may mắn ngay trên lớp. Khung Ma
        trận hiện tại là mẫu tham khảo, vẫn cần thầy cô duyệt chuyên môn.
      </p>
    </div>
  );
}
