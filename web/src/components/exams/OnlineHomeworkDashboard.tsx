"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Lock,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { MathText } from "@/components/exams/MathText";
import { QUESTION_TYPE_LABELS } from "@/lib/exams/matrix";
import {
  parseHomeworkSubmissionBlob,
  type HomeworkAnalyticsSummary,
  type HomeworkSubmissionRow,
  type OnlineHomeworkSettings,
} from "@/lib/exams/onlineHomework";

export interface OnlineHomeworkExamMeta {
  id: string;
  title: string;
  subject: string;
  grade: string;
  shareCode: string;
  isOnlineOpen: boolean;
  durationMinutes: number;
}

export interface OnlineHomeworkQuestionCounts {
  total: number;
  gradable: number;
  essay: number;
}

function isoToDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatDurationShort(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return m > 0 ? `${m}p ${s}s` : `${s}s`;
}

function formatSubmittedAt(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}

export function OnlineHomeworkDashboard({
  initialExam,
  initialSettings,
  questionCounts,
  initialSubmissions,
  initialAnalytics,
  isPro,
}: {
  initialExam: OnlineHomeworkExamMeta;
  initialSettings: OnlineHomeworkSettings;
  questionCounts: OnlineHomeworkQuestionCounts;
  initialSubmissions: HomeworkSubmissionRow[];
  initialAnalytics: HomeworkAnalyticsSummary;
  isPro: boolean;
}) {
  const [exam, setExam] = useState<OnlineHomeworkExamMeta>(initialExam);
  const [durationInput, setDurationInput] = useState<number>(
    initialSettings.durationMinutes
  );
  const [deadlineInput, setDeadlineInput] = useState<string>(
    isoToDatetimeLocalValue(initialSettings.deadlineAt)
  );
  const [showReviewInput, setShowReviewInput] = useState<boolean>(
    initialSettings.showReviewAfterSubmit
  );
  const [instructionsInput, setInstructionsInput] = useState<string>(
    initialSettings.instructions
  );

  const [submissions, setSubmissions] =
    useState<HomeworkSubmissionRow[]>(initialSubmissions);
  const [analytics, setAnalytics] =
    useState<HomeworkAnalyticsSummary>(initialAnalytics);

  const [shareUrl, setShareUrl] = useState<string>(
    `/test/${initialExam.shareCode}`
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const [savingSettings, setSavingSettings] = useState(false);
  const [togglingOpen, setTogglingOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Tạo link tuyệt đối + mã QR async (không gọi setState đồng bộ trong effect)
  useEffect(() => {
    let active = true;
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/test/${exam.shareCode}`
        : `/test/${exam.shareCode}`;

    QRCode.toDataURL(fullUrl, {
      width: 220,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((dataUrl) => {
        if (!active) return;
        setShareUrl(fullUrl);
        setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!active) return;
        setShareUrl(fullUrl);
      });

    return () => {
      active = false;
    };
  }, [exam.shareCode]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return submissions;
    return submissions.filter(
      (s) =>
        s.student_name.toLowerCase().includes(q) ||
        (s.class_name ?? "").toLowerCase().includes(q)
    );
  }, [submissions, searchQuery]);

  async function handleRefresh() {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/exams/${encodeURIComponent(exam.id)}/online`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error ?? "Không thể làm mới dữ liệu lúc này.");
        return;
      }
      if (data.exam) setExam(data.exam);
      if (Array.isArray(data.submissions)) setSubmissions(data.submissions);
      if (data.analytics) setAnalytics(data.analytics);
      setSuccessMsg("Đã cập nhật danh sách bài nộp mới nhất.");
    } catch {
      setErrorMsg("Lỗi kết nối khi tải lại bảng điểm.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleToggleOpen() {
    setTogglingOpen(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextOpen = !exam.isOnlineOpen;
    try {
      const res = await fetch(`/api/exams/${encodeURIComponent(exam.id)}/online`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOnlineOpen: nextOpen }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error ?? "Không thể thay đổi trạng thái nhận bài.");
        return;
      }
      setExam((prev) => ({
        ...prev,
        shareCode: data.shareCode ?? prev.shareCode,
        isOnlineOpen: Boolean(data.isOnlineOpen),
      }));
      setSuccessMsg(
        nextOpen
          ? "Đã mở nhận bài Online! Thầy cô có thể gửi link hoặc mã QR cho học sinh."
          : "Đã đóng nhận bài Online. Học sinh sẽ không nộp thêm được nữa."
      );
    } catch {
      setErrorMsg("Lỗi mạng khi cập nhật trạng thái nhận bài.");
    } finally {
      setTogglingOpen(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedDeadline = deadlineInput
      ? new Date(deadlineInput).toISOString()
      : null;

    try {
      const res = await fetch(`/api/exams/${encodeURIComponent(exam.id)}/online`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: {
            durationMinutes: durationInput,
            deadlineAt: parsedDeadline,
            showReviewAfterSubmit: showReviewInput,
            instructions: instructionsInput,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error ?? "Không thể lưu cài đặt thi Online.");
        return;
      }
      setSuccessMsg("Đã lưu cài đặt giao bài Online.");
    } catch {
      setErrorMsg("Lỗi kết nối khi lưu cài đặt.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg("Không sao chép tự động được, thầy cô hãy chọn link và nhấn Ctrl+C.");
    }
  }

  async function handleDeleteSubmission(sub: HomeworkSubmissionRow) {
    const confirmed = window.confirm(
      `Xóa bài nộp của học sinh "${sub.student_name}" (${sub.score} điểm)?`
    );
    if (!confirmed) return;

    setDeletingId(sub.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/exams/${encodeURIComponent(exam.id)}/online`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deleteSubmissionId: sub.id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? "Không thể xóa bài nộp này.");
        return;
      }
      await handleRefresh();
    } catch {
      setErrorMsg("Lỗi kết nối khi xóa bài nộp.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleExportExcel() {
    if (!isPro) {
      setErrorMsg(
        "Tính năng xuất bảng điểm Excel (.xlsx) chỉ khả dụng ở gói Pro. Thầy cô hãy nâng cấp để tải file bảng điểm chi tiết và phân tích câu sai."
      );
      return;
    }

    setExportingExcel(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/exams/${encodeURIComponent(exam.id)}/online/export-excel`
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? "Không thể xuất file Excel lúc này.");
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${exam.title} - Bảng điểm.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setErrorMsg("Lỗi mạng khi tải file Excel.");
    } finally {
      setExportingExcel(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header đề thi */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                exam.isOnlineOpen
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-zinc-100 text-zinc-600"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              {exam.isOnlineOpen ? "Đang mở nhận bài" : "Đang đóng nhận bài"}
            </span>
            <span className="text-xs text-zinc-500">
              {[exam.subject, exam.grade].filter(Boolean).join(" · ") ||
                "Bài kiểm tra Online"}
            </span>
            <span className="rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
              {questionCounts.gradable} câu tự chấm
              {questionCounts.essay > 0
                ? ` · ${questionCounts.essay} tự luận`
                : ""}
            </span>
          </div>
          <h1 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            Giao đề thi Online — {exam.title}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Gửi link hoặc mã QR cho học sinh làm bài tại nhà (không cần đăng
            nhập). Hệ thống tự chấm điểm, thống kê Top 5 câu sai nhiều nhất và
            xuất bảng điểm Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/exams/${exam.id}`} className="desk-button text-xs">
            <ArrowLeft className="h-4 w-4" />
            Ngân hàng câu hỏi
          </Link>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="desk-button text-xs"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Làm mới điểm
          </button>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Khối 1: Đường link chia sẻ + Cài đặt giao bài */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Bên trái: Link & QR gửi học sinh */}
        <div className="bento-card flex flex-col justify-between gap-5 p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-zinc-900">
                  Link làm bài gửi học sinh
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Gửi qua nhóm Zalo lớp hoặc chiếu mã QR lên bảng.
                </p>
              </div>
              <button
                type="button"
                disabled={togglingOpen || questionCounts.total === 0}
                onClick={() => void handleToggleOpen()}
                className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-bold shadow-sm transition disabled:opacity-50 ${
                  exam.isOnlineOpen
                    ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
                    : "bg-teal-600 text-white hover:bg-teal-700"
                }`}
              >
                {togglingOpen
                  ? "Đang lưu..."
                  : exam.isOnlineOpen
                    ? "Đóng nhận bài"
                    : "Mở nhận bài ngay"}
              </button>
            </div>

            {questionCounts.total === 0 && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                Đề thi chưa có câu hỏi nào. Hãy quay lại Ngân hàng câu hỏi để
                thêm câu trước khi mở nhận bài.
              </p>
            )}

            <div className="mt-4 flex items-center gap-2 rounded-xl border border-zinc-200 bg-[#f7f8fa] p-2">
              <input
                type="text"
                readOnly
                aria-label="Đường link làm bài thi Online"
                value={shareUrl}
                className="min-w-0 flex-1 bg-transparent px-2 text-xs font-semibold text-zinc-800 outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-semibold text-white transition hover:bg-zinc-800"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-teal-400" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Sao chép
                  </>
                )}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-4">
              {qrDataUrl && (
                <div className="rounded-xl border border-zinc-200 bg-white p-2 shadow-2xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt="Mã QR bài thi Online"
                    className="h-32 w-32"
                  />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-2 text-xs text-zinc-600">
                <p>
                  Mã bài thi:{" "}
                  <strong className="font-mono text-zinc-900">
                    {exam.shareCode}
                  </strong>
                </p>
                <p>
                  Học sinh mở link, gõ <strong>Họ tên</strong> và làm bài có
                  đồng hồ đếm ngược, tự động nộp khi hết giờ.
                </p>
                <a
                  href={`/test/${encodeURIComponent(exam.shareCode)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-teal-700 hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Mở thử màn hình học sinh
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bên phải: Cài đặt thời gian, hạn nộp & hiển thị đáp án */}
        <form
          onSubmit={handleSaveSettings}
          className="bento-card space-y-4 p-5 lg:col-span-7"
        >
          <div>
            <h2 className="text-base font-bold text-zinc-900">
              Cài đặt thời gian &amp; hạn nộp bài
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Tùy chỉnh đồng hồ đếm ngược và quyền xem đáp án sau khi học sinh
              nộp bài.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="hw-duration"
                className="block text-xs font-bold text-zinc-700"
              >
                Thời gian làm bài (phút)
              </label>
              <input
                id="hw-duration"
                type="number"
                min={1}
                max={240}
                value={durationInput}
                onChange={(e) =>
                  setDurationInput(Math.max(1, Number(e.target.value) || 1))
                }
                className="mt-1.5 min-h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="hw-deadline"
                  className="block text-xs font-bold text-zinc-700"
                >
                  Hạn chót nộp bài (tùy chọn)
                </label>
                {deadlineInput && (
                  <button
                    type="button"
                    onClick={() => setDeadlineInput("")}
                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    Bỏ giới hạn
                  </button>
                )}
              </div>
              <input
                id="hw-deadline"
                type="datetime-local"
                value={deadlineInput}
                onChange={(e) => setDeadlineInput(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="hw-instructions"
              className="block text-xs font-bold text-zinc-700"
            >
              Dặn dò trước khi làm bài (tùy chọn)
            </label>
            <textarea
              id="hw-instructions"
              rows={2}
              maxLength={500}
              value={instructionsInput}
              onChange={(e) => setInstructionsInput(e.target.value)}
              placeholder="Ví dụ: Các em làm bài nghiêm túc, không mở tài liệu, nộp trước 21h tối nay."
              className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-700">
              <input
                type="checkbox"
                checked={showReviewInput}
                onChange={(e) => setShowReviewInput(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
              />
              Cho học sinh xem đáp án &amp; giải thích ngay sau khi nộp
            </label>

            <button
              type="submit"
              disabled={savingSettings}
              className="desk-button desk-button-primary text-xs"
            >
              <Save className="h-4 w-4" />
              {savingSettings ? "Đang lưu..." : "Lưu cài đặt"}
            </button>
          </div>
        </form>
      </section>

      {/* Khối 2: KPI tổng quan */}
      <section
        aria-label="Thống kê điểm số bài thi Online"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="bento-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>Bài đã nộp</span>
            <Users className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900">
            {analytics.totalSubmissions}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Học sinh hoàn thành bài thi
          </p>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>Điểm trung bình</span>
            <Trophy className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-teal-700">
            {analytics.totalSubmissions > 0
              ? analytics.averageScore.toFixed(2).replace(".", ",")
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Thấp nhất:{" "}
            {analytics.totalSubmissions > 0
              ? analytics.lowestScore.toFixed(2).replace(".", ",")
              : "—"}
          </p>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>Điểm cao nhất</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-600">
            {analytics.totalSubmissions > 0
              ? analytics.highestScore.toFixed(2).replace(".", ",")
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Giỏi (≥8đ): {analytics.distribution.excellent} · Khá:{" "}
            {analytics.distribution.good}
          </p>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>Tỷ lệ đạt (≥ 5,0đ)</span>
            <FileSpreadsheet className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900">
            {analytics.totalSubmissions > 0 ? `${analytics.passRatePct}%` : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Đạt: {analytics.passCount} · Dưới 5đ: {analytics.distribution.below}
          </p>
        </div>
      </section>

      {/* Khối 3: Top 5 câu cả lớp sai nhiều nhất */}
      <section className="bento-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900">
              <AlertTriangle className="h-4 w-4 text-orange-500" />
              Top 5 câu cả lớp sai nhiều nhất
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Giúp thầy cô biết ngay câu nào học sinh hay nhầm để tập trung chữa
              bài trên lớp.
            </p>
          </div>
        </div>

        {analytics.totalSubmissions === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-zinc-200 bg-[#f7f8fa] px-4 py-8 text-center text-sm text-zinc-500">
            Chưa có học sinh nào nộp bài. Khi có bài nộp, hệ thống sẽ tự động
            xếp hạng các câu có tỷ lệ sai cao nhất tại đây.
          </p>
        ) : analytics.topWrongQuestions.length === 0 ? (
          <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-5 text-center text-sm font-medium text-emerald-800">
            Tuyệt vời! Toàn bộ học sinh đã nộp đều trả lời đúng tất cả các câu
            tự chấm.
          </p>
        ) : (
          <ol className="mt-4 space-y-3">
            {analytics.topWrongQuestions.map((item, idx) => (
              <li
                key={item.questionId}
                className="rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-orange-600 text-xs font-extrabold text-white">
                      {idx + 1}
                    </span>
                    <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-xs font-bold text-white">
                      Câu {item.questionNumber}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-zinc-600 ring-1 ring-zinc-200">
                      {QUESTION_TYPE_LABELS[item.questionType].short}
                    </span>
                    {item.topic && (
                      <span className="text-xs text-zinc-500">
                        · {item.topic}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-extrabold text-rose-600">
                    {item.wrongRatePct}% sai ({item.wrongCount}/
                    {item.totalAttempts} HS)
                  </span>
                </div>

                {/* Thanh tỷ lệ sai */}
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-500 to-rose-600"
                    style={{ width: `${Math.min(100, item.wrongRatePct)}%` }}
                  />
                </div>

                <div className="mt-2.5 text-sm leading-6 text-zinc-900">
                  <MathText text={item.content} />
                </div>

                <p className="mt-1.5 text-xs text-zinc-600">
                  Đáp án đúng:{" "}
                  <strong className="text-teal-800">
                    <MathText text={item.correctAnswerText} />
                  </strong>
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Khối 4: Bảng điểm chi tiết & Xuất Excel */}
      <section className="bento-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 p-5">
          <div>
            <h2 className="text-base font-bold text-zinc-900">
              Bảng điểm học sinh ({submissions.length})
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Tự động chấm theo chuẩn Công văn 7991 / Thông tư 27 ngay khi học
              sinh nộp bài.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                aria-label="Tìm học sinh theo tên hoặc lớp"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên học sinh, lớp..."
                className="min-h-10 w-52 rounded-xl border border-zinc-200 bg-[#f7f8fa] py-2 pr-3 pl-9 text-xs text-zinc-900 outline-none focus:border-teal-500 focus:bg-white"
              />
            </div>

            <button
              type="button"
              disabled={exportingExcel}
              onClick={() => void handleExportExcel()}
              title={
                isPro
                  ? "Tải file Excel gồm Bảng điểm chi tiết và Top câu sai nhiều nhất"
                  : "Tính năng xuất bảng điểm Excel thuộc gói Pro"
              }
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-bold shadow-sm transition disabled:opacity-50 ${
                isPro
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
              }`}
            >
              {isPro ? (
                <FileSpreadsheet className="h-4 w-4" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-amber-700" />
              )}
              {exportingExcel
                ? "Đang xuất Excel..."
                : isPro
                  ? "Xuất bảng điểm Excel (.xlsx)"
                  : "Xuất Excel · Gói Pro"}
            </button>
          </div>
        </div>

        {filteredSubmissions.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-zinc-500">
            {submissions.length === 0
              ? "Chưa có bài nộp nào. Bấm 'Mở nhận bài ngay' và gửi link cho học sinh nhé!"
              : "Không tìm thấy học sinh nào khớp với từ khóa vừa nhập."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-zinc-100 bg-[#f7f8fa] text-xs font-semibold text-zinc-500">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Họ và tên</th>
                  <th className="px-4 py-3">Lớp / Tổ</th>
                  <th className="px-4 py-3">Điểm</th>
                  <th className="px-4 py-3">Câu đúng</th>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Nộp lúc</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredSubmissions.map((sub, idx) => {
                  const blob = parseHomeworkSubmissionBlob(sub.answers_json);
                  const essayEntries = Object.entries(blob.essayResponses);
                  const isExpanded = expandedSubId === sub.id;
                  const scoreBadge =
                    sub.score >= 8
                      ? "bg-emerald-50 text-emerald-700"
                      : sub.score >= 5
                        ? "bg-teal-50 text-teal-800"
                        : "bg-rose-50 text-rose-700";

                  return (
                    <tr key={sub.id} className="hover:bg-[#f7f8fa]/70">
                      <td className="px-4 py-3 text-xs text-zinc-500">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-semibold text-zinc-900">
                        <div>{sub.student_name}</div>
                        {isExpanded && essayEntries.length > 0 && (
                          <div className="mt-2 space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-xs font-normal text-zinc-800">
                            <p className="font-bold text-amber-900">
                              Bài làm tự luận đã gửi:
                            </p>
                            {essayEntries.map(([qId, text], eIdx) => (
                              <p key={qId} className="whitespace-pre-wrap">
                                <strong>Tự luận {eIdx + 1}:</strong> {text}
                              </p>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-600">
                        {sub.class_name || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-lg px-2.5 py-0.5 text-xs font-extrabold ${scoreBadge}`}
                        >
                          {Number(sub.score).toFixed(2).replace(".", ",")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-zinc-700">
                        {blob.correctCount}/{blob.totalGradable || questionCounts.gradable}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-600">
                        {formatDurationShort(blob.durationSeconds)}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-500">
                        {formatSubmittedAt(sub.submitted_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {essayEntries.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSubId(isExpanded ? null : sub.id)
                              }
                              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                            >
                              {isExpanded ? "Ẩn tự luận" : "Xem tự luận"}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={deletingId === sub.id}
                            onClick={() => void handleDeleteSubmission(sub)}
                            aria-label={`Xóa bài nộp của ${sub.student_name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

