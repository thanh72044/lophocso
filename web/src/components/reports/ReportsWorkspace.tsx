"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  MessageSquareText,
  Phone,
  Plus,
  Printer,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wand2,
  X,
} from "lucide-react";
import {
  COMMENT_TONE_LABELS,
  buildRuleBasedStudentComment,
  buildZaloGroupLookupMessage,
  buildZaloParentMessage,
  parsePaperScoreValue,
  parsePastedParentPhones,
  type CommentTone,
  type ReportSubmissionRow,
  type StudentReportBundle,
} from "@/lib/reports/parentReport";
import type { ReportClassRow } from "@/lib/reports/parentReportServer";

function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}

export function ReportsWorkspace({
  allClasses,
  selectedClass,
  initialReports,
  teacherName,
  schoolName,
  isPro,
  isAdmin,
  initialAiCredits,
}: {
  allClasses: readonly ReportClassRow[];
  selectedClass: ReportClassRow | null;
  initialReports: StudentReportBundle[];
  teacherName: string;
  schoolName: string;
  isPro: boolean;
  isAdmin: boolean;
  initialAiCredits: number;
}) {
  const [reports, setReports] = useState<StudentReportBundle[]>(initialReports);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    () => initialReports[0]?.student.id ?? ""
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [tone, setTone] = useState<CommentTone>("than_thien");
  const [extraNote, setExtraNote] = useState("");
  const [aiCredits, setAiCredits] = useState<number>(initialAiCredits);

  // Bản nháp lời nhận xét đang gõ theo từng học sinh (tránh mất chữ khi bấm chuyển qua lại)
  const [draftByStudent, setDraftByStudent] = useState<Record<string, string>>(
    () => {
      const init: Record<string, string> = {};
      for (const r of initialReports) {
        init[r.student.id] = r.savedComment;
      }
      return init;
    }
  );

  const [saving, setSaving] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [paperTitle, setPaperTitle] = useState("");
  const [paperScore, setPaperScore] = useState("");
  const [paperDate, setPaperDate] = useState("");
  const [savingPaperScore, setSavingPaperScore] = useState(false);
  const [deletingPaperId, setDeletingPaperId] = useState<string | null>(null);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [copiedGroupZalo, setCopiedGroupZalo] = useState(false);
  const [showPhonesModal, setShowPhonesModal] = useState(false);
  const [phoneDrafts, setPhoneDrafts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const r of initialReports) {
      map[r.student.id] = r.parentPhone;
    }
    return map;
  });
  const [pastePhonesText, setPastePhonesText] = useState("");
  const [savingPhones, setSavingPhones] = useState(false);
  const [copiedZalo, setCopiedZalo] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [shareUrl, setShareUrl] = useState<string>("");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.student.full_name.toLowerCase().includes(q) ||
        (r.student.team_name ?? "").toLowerCase().includes(q)
    );
  }, [reports, searchQuery]);

  const activeBundle = useMemo(
    () =>
      reports.find((r) => r.student.id === selectedStudentId) ??
      reports[0] ??
      null,
    [reports, selectedStudentId]
  );

  const activeShareCode = activeBundle?.student.parent_share_code?.trim() ?? "";

  // Tạo link & mã QR công khai async (chỉ khi tài khoản Pro/Admin)
  useEffect(() => {
    let active = true;
    if (!isPro || !activeShareCode) {
      Promise.resolve().then(() => {
        if (!active) return;
        setShareUrl("");
        setQrDataUrl("");
      });
      return () => {
        active = false;
      };
    }

    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/parent/${activeShareCode}`
        : `/parent/${activeShareCode}`;

    QRCode.toDataURL(fullUrl, {
      width: 180,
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
  }, [isPro, activeShareCode]);

  const activeDraft = activeBundle
    ? (draftByStudent[activeBundle.student.id] ?? activeBundle.savedComment)
    : "";

  const commentedCount = useMemo(
    () => reports.filter((r) => Boolean(r.savedComment.trim())).length,
    [reports]
  );

  const phoneEnteredCount = useMemo(
    () => reports.filter((r) => Boolean(r.parentPhone.trim())).length,
    [reports]
  );

  function getClassLookupUrl(): string {
    if (!selectedClass) return "";
    const path = `/tra-cuu/${encodeURIComponent(selectedClass.id)}`;
    return typeof window !== "undefined"
      ? `${window.location.origin}${path}`
      : path;
  }

  async function handleBatchGenerateComments() {
    if (!selectedClass || batchGenerating) return;
    const missingCount = reports.filter((r) => !r.savedComment.trim()).length;
    let overwriteExisting = false;
    if (missingCount === 0) {
      const ok = window.confirm(
        "Tất cả học sinh trong lớp đều đã có lời nhận xét. Thầy cô có muốn tạo mới lại mẫu (0đ AI) cho toàn bộ lớp không?"
      );
      if (!ok) return;
      overwriteExisting = true;
    }

    setBatchGenerating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/reports/batch-comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId: selectedClass.id,
          tone,
          overwriteExisting,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        generatedCount?: number;
        commentsByStudent?: Record<
          string,
          { comment: string; updatedAt: string | null }
        >;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Không thể tạo nhận xét hàng loạt lúc này.");
        return;
      }

      const map = data.commentsByStudent ?? {};
      setReports((prev) =>
        prev.map((r) =>
          map[r.student.id]
            ? {
                ...r,
                savedComment: map[r.student.id].comment,
                savedCommentAt: map[r.student.id].updatedAt,
              }
            : r
        )
      );
      setDraftByStudent((prev) => {
        const next = { ...prev };
        for (const [stId, item] of Object.entries(map)) {
          next[stId] = item.comment;
        }
        return next;
      });
      setSuccessMsg(
        `Đã tự động lập & lưu lời nhận xét (0đ AI) cho ${data.generatedCount ?? 0} học sinh trong lớp ${selectedClass.name}!`
      );
    } catch {
      setErrorMsg("Mất kết nối mạng khi tạo nhận xét hàng loạt.");
    } finally {
      setBatchGenerating(false);
    }
  }

  async function handleCopyZaloGroupMessage() {
    if (!selectedClass || !isPro) return;
    const msg = buildZaloGroupLookupMessage({
      className: selectedClass.name,
      schoolName,
      teacherName,
      lookupUrl: getClassLookupUrl(),
      hasPhoneNumbers: phoneEnteredCount > 0,
    });
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedGroupZalo(true);
      window.setTimeout(() => setCopiedGroupZalo(false), 2400);
    } catch {
      setErrorMsg("Không sao chép tự động được, thầy cô hãy chọn tay link.");
    }
  }

  function handleApplyPastedPhones() {
    if (!pastePhonesText.trim()) return;
    const matched = parsePastedParentPhones(
      pastePhonesText,
      reports.map((r) => r.student)
    );
    if (matched.length === 0) {
      setErrorMsg(
        "Chưa khớp được dòng nào. Thầy cô dán theo dạng: Họ và tên [Tab hoặc dấu gạch] Số điện thoại (VD: Lê Hoàng Cường - 0912345678)."
      );
      return;
    }
    setPhoneDrafts((prev) => {
      const next = { ...prev };
      for (const item of matched) {
        next[item.studentId] = item.phone;
      }
      return next;
    });
    setPastePhonesText("");
    setErrorMsg(null);
    setSuccessMsg(
      `Đã điền sẵn SĐT cho ${matched.length} học sinh. Bấm "Lưu danh sách SĐT" để ghi vào Supabase!`
    );
  }

  async function handleSaveParentPhones() {
    if (!selectedClass || savingPhones) return;
    setSavingPhones(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const entries = reports.map((r) => ({
        studentId: r.student.id,
        phone: phoneDrafts[r.student.id] ?? "",
      }));
      const res = await fetch("/api/reports/parent-phones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId: selectedClass.id,
          entries,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        savedNonEmptyCount?: number;
        phonesByStudent?: Record<string, string>;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Không thể lưu danh sách SĐT phụ huynh.");
        return;
      }

      const savedMap = data.phonesByStudent ?? {};
      setReports((prev) =>
        prev.map((r) => ({
          ...r,
          parentPhone:
            r.student.id in savedMap ? savedMap[r.student.id] : r.parentPhone,
        }))
      );
      setPhoneDrafts((prev) => ({ ...prev, ...savedMap }));
      setSuccessMsg(
        `Đã lưu vào Supabase danh sách SĐT phụ huynh (${data.savedNonEmptyCount ?? 0}/${reports.length} em có SĐT).`
      );
    } catch {
      setErrorMsg("Mất kết nối mạng khi lưu SĐT phụ huynh.");
    } finally {
      setSavingPhones(false);
    }
  }

  function handlePrintPinSlips() {
    if (!selectedClass || typeof window === "undefined") return;
    const lookupUrl = getClassLookupUrl();
    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const cardsHtml = reports
      .map(
        (r) => `
      <div class="slip">
        <div class="top">${escapeHtml(schoolName || "LỚP HỌC SỐ")} · LỚP ${escapeHtml(selectedClass.name)}</div>
        <div class="name">${r.student.order_no}. ${escapeHtml(r.student.full_name)}</div>
        <div class="row"><strong>Link tra cứu:</strong> ${escapeHtml(lookupUrl)}</div>
        <div class="row"><strong>Mã PIN bảo mật:</strong> <span class="pin">${escapeHtml(r.lookupPin)}</span>${r.parentPhone ? ` &nbsp;|&nbsp; <strong>Hoặc 4 số cuối SĐT:</strong> ${escapeHtml(r.parentPhone.slice(-4))}` : ""}</div>
        <div class="note">Quý phụ huynh mở link trên Zalo, nhập Họ tên con + Mã PIN (hoặc 4 số cuối SĐT) để xem phiếu nhận xét riêng tư.</div>
      </div>`
      )
      .join("");

    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
      setErrorMsg("Trình duyệt đang chặn cửa sổ bật lên để in phiếu cắt.");
      return;
    }
    win.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu mã tra cứu Phụ huynh - Lớp ${escapeHtml(selectedClass.name)}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 16px; color: #111; }
      h1 { font-size: 16px; margin: 0 0 12px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .slip { border: 1px dashed #666; border-radius: 8px; padding: 10px 12px; break-inside: avoid; }
      .top { font-size: 10px; font-weight: 700; color: #0f766e; text-transform: uppercase; }
      .name { font-size: 14px; font-weight: 800; margin: 4px 0 6px; }
      .row { font-size: 11px; margin: 3px 0; word-break: break-all; }
      .pin { font-family: monospace; font-size: 13px; font-weight: 800; background: #f0fdfa; border: 1px solid #14b8a6; padding: 1px 6px; border-radius: 4px; }
      .note { font-size: 10px; color: #555; margin-top: 6px; }
      @media print { body { padding: 0; } }
    </style></head><body>
    <h1>PHIẾU CẮT MÃ TRA CỨU PHỤ HUYNH — LỚP ${escapeHtml(selectedClass.name)}</h1>
    <div class="grid">${cardsHtml}</div>
    <script>window.onload = function(){ window.print(); };</script>
    </body></html>`);
    win.document.close();
  }

  function updateDraft(studentId: string, nextText: string) {
    setDraftByStudent((prev) => ({ ...prev, [studentId]: nextText }));
  }

  function handleRuleBasedDraft() {
    if (!activeBundle || !selectedClass) return;
    setErrorMsg(null);
    const suggestion = buildRuleBasedStudentComment({
      bundle: activeBundle,
      className: selectedClass.name,
      tone,
    });
    updateDraft(activeBundle.student.id, suggestion);
    setSuccessMsg(
      "Đã tạo mẫu nhận xét nhanh (0đ AI) theo sao thi đua & điểm thi của em. Thầy cô chỉnh lại rồi bấm Lưu nhé!"
    );
  }

  async function handleGenerateAiComment() {
    if (!activeBundle || generatingAi) return;
    setGeneratingAi(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/ai/student-comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: activeBundle.student.id,
          tone,
          extraNote,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        comment?: string;
        updatedAt?: string | null;
        remainingCredits?: number;
      };

      if (!res.ok || !data.comment) {
        setErrorMsg(data.error ?? "Không thể gọi AI gợi ý nhận xét lúc này.");
        return;
      }

      const generated = data.comment;
      updateDraft(activeBundle.student.id, generated);
      setReports((prev) =>
        prev.map((r) =>
          r.student.id === activeBundle.student.id
            ? {
                ...r,
                savedComment: generated,
                savedCommentAt: data.updatedAt ?? new Date().toISOString(),
              }
            : r
        )
      );
      if (typeof data.remainingCredits === "number") {
        setAiCredits(data.remainingCredits);
      }
      setSuccessMsg(
        "AI đã soạn và tự động lưu lời nhận xét cá nhân hóa cho học sinh này!"
      );
    } catch {
      setErrorMsg("Mất kết nối mạng khi gọi AI. Thầy cô thử lại nhé!");
    } finally {
      setGeneratingAi(false);
    }
  }

  async function handleSaveComment() {
    if (!activeBundle || saving) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/reports/comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: activeBundle.student.id,
          comment: activeDraft,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        comment?: string;
        updatedAt?: string | null;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Không thể lưu lời nhận xét.");
        return;
      }

      setReports((prev) =>
        prev.map((r) =>
          r.student.id === activeBundle.student.id
            ? {
                ...r,
                savedComment: data.comment ?? activeDraft.trim(),
                savedCommentAt: data.updatedAt ?? null,
              }
            : r
        )
      );
      setSuccessMsg(
        activeDraft.trim()
          ? `Đã lưu phiếu nhận xét cho em ${activeBundle.student.full_name}.`
          : "Đã xóa lời nhận xét đã lưu."
      );
    } catch {
      setErrorMsg("Mất kết nối mạng khi lưu lời nhận xét.");
    } finally {
      setSaving(false);
    }
  }

  function recalcExamDigest(subs: ReportSubmissionRow[]) {
    const sorted = [...subs].sort(
      (a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at)
    );
    const scores = sorted.map((s) => Number(s.score) || 0);
    return {
      count: sorted.length,
      averageScore:
        scores.length > 0
          ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) /
            100
          : null,
      highestScore:
        scores.length > 0 ? Math.round(Math.max(...scores) * 100) / 100 : null,
      lowestScore:
        scores.length > 0 ? Math.round(Math.min(...scores) * 100) / 100 : null,
      recentSubmissions: sorted.slice(0, 12),
    };
  }

  async function handleAddPaperScore(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBundle || savingPaperScore) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanedTitle = paperTitle.trim();
    if (cleanedTitle.length < 2) {
      setErrorMsg("Thầy cô hãy nhập tên bài thi giấy (VD: Kiểm tra 15 phút).");
      return;
    }
    const parsed = parsePaperScoreValue(paperScore);
    if (parsed === null) {
      setErrorMsg("Điểm số phải từ 0 đến 10 (có thể nhập 8,5 hoặc 8.5).");
      return;
    }

    setSavingPaperScore(true);
    try {
      const res = await fetch("/api/reports/paper-score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: activeBundle.student.id,
          title: cleanedTitle,
          score: parsed,
          examDate: paperDate || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        entry?: ReportSubmissionRow;
      };
      if (!res.ok || !data.entry) {
        setErrorMsg(data.error ?? "Không thể lưu điểm thi giấy.");
        return;
      }

      const newEntry = data.entry;
      setReports((prev) =>
        prev.map((r) =>
          r.student.id === activeBundle.student.id
            ? {
                ...r,
                exams: recalcExamDigest([
                  newEntry,
                  ...r.exams.recentSubmissions,
                ]),
              }
            : r
        )
      );
      setPaperTitle("");
      setPaperScore("");
      setPaperDate("");
      setSuccessMsg(
        `Đã thêm điểm thi giấy "${newEntry.exam_title}" (${newEntry.score.toFixed(2).replace(".", ",")}đ) cho em ${activeBundle.student.full_name}.`
      );
    } catch {
      setErrorMsg("Mất kết nối mạng khi lưu điểm thi giấy.");
    } finally {
      setSavingPaperScore(false);
    }
  }

  async function handleDeletePaperScore(entryId: string) {
    if (!activeBundle || deletingPaperId) return;
    setDeletingPaperId(entryId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/reports/paper-score?entryId=${encodeURIComponent(entryId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error ?? "Không thể xóa điểm thi giấy này.");
        return;
      }
      setReports((prev) =>
        prev.map((r) =>
          r.student.id === activeBundle.student.id
            ? {
                ...r,
                exams: recalcExamDigest(
                  r.exams.recentSubmissions.filter((s) => s.id !== entryId)
                ),
              }
            : r
        )
      );
    } catch {
      setErrorMsg("Lỗi kết nối khi xóa điểm thi giấy.");
    } finally {
      setDeletingPaperId(null);
    }
  }

  async function handleCopyZaloMessage() {
    if (!activeBundle || !selectedClass) return;
    const message = buildZaloParentMessage({
      bundle: activeBundle,
      className: selectedClass.name,
      teacherName,
      schoolName,
      comment: activeDraft,
      shareUrl: isPro ? shareUrl : null,
    });
    try {
      await navigator.clipboard.writeText(message);
      setCopiedZalo(true);
      window.setTimeout(() => setCopiedZalo(false), 2200);
    } catch {
      setErrorMsg("Không sao chép tự động được, thầy cô hãy chọn tay nội dung.");
    }
  }

  async function handleCopyParentLink() {
    if (!isPro || !shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setErrorMsg("Không sao chép tự động được đường link.");
    }
  }

  if (allClasses.length === 0 || !selectedClass) {
    return (
      <section className="bento-card border-dashed px-6 py-16 text-center">
        <Users className="mx-auto h-10 w-10 text-zinc-300" />
        <h1 className="mt-4 text-lg font-bold text-zinc-900">
          Chưa có lớp học để lập Phiếu nhận xét
        </h1>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-500">
          Thầy cô hãy tạo lớp học và nhập danh sách học sinh trước, sau đó quay
          lại đây để tổng hợp điểm sao thi đua, điểm kiểm tra và gửi Zalo phụ
          huynh.
        </p>
        <Link
          href="/classes"
          className="desk-button desk-button-primary mt-5 text-xs"
        >
          Đi tới Quản lý Lớp học
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-5 pb-12">
      {/* Header chọn lớp */}
      <section className="bento-card print:hidden flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800">
              <MessageSquareText className="h-3.5 w-3.5" />
              Phiếu nhận xét &amp; Zalo Phụ huynh
            </span>
            <span className="text-xs text-zinc-500">
              Đã hoàn thiện {commentedCount}/{reports.length} phiếu
            </span>
          </div>
          <h1 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            Báo cáo học tập — Lớp {selectedClass.name}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Tự động gộp điểm sao thi đua, điểm Thi Online và điểm thi giấy nhập
            tay của từng em → soạn nhận xét 1 chạm → gửi Zalo phụ huynh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {allClasses.length > 1 && (
            <nav
              aria-label="Chọn lớp lập phiếu"
              className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200 bg-[#f7f8fa] p-1"
            >
              {allClasses.map((cls) => {
                const active = cls.id === selectedClass.id;
                return (
                  <Link
                    key={cls.id}
                    href={`/reports?classId=${encodeURIComponent(cls.id)}`}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-zinc-900 text-white shadow-2xs"
                        : "text-zinc-600 hover:bg-white hover:text-zinc-900"
                    }`}
                  >
                    {cls.name}
                  </Link>
                );
              })}
            </nav>
          )}

          <Link
            href={`/classes/${encodeURIComponent(selectedClass.id)}/behavior`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
          >
            <Star className="h-4 w-4 fill-amber-400 text-amber-600" />
            Bảng sao lớp {selectedClass.name}
          </Link>
        </div>
      </section>

      {/* Thanh Gửi hàng loạt 1 Link Nhóm Zalo Lớp (0đ phí · Bảo mật từng phụ huynh) */}
      {reports.length > 0 && (
        <section className="print:hidden rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50/80 via-white to-sky-50/60 p-5 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Gửi 1 lần cho cả Nhóm Zalo · Bảo mật từng phụ huynh
                </span>
                <span className="text-xs font-semibold text-teal-900">
                  {commentedCount}/{reports.length} phiếu đã viết ·{" "}
                  {phoneEnteredCount}/{reports.length} em có SĐT PH · 100% có
                  Mã PIN 6 ký tự
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-5 text-zinc-600">
                Thay vì nhắn lẻ từng người, thầy cô chỉ cần bấm{" "}
                <strong>Tạo nhận xét cả lớp</strong> rồi thả{" "}
                <strong>duy nhất 1 link tra cứu</strong> vào nhóm Zalo lớp.
                Phụ huynh mở link nhập <strong>Họ tên con + SĐT Phụ huynh (4 số cuối)</strong>{" "}
                hoặc <strong>Mã PIN 6 ký tự</strong> để xem phiếu riêng tư của
                đúng con mình (0đ phí).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={batchGenerating}
                onClick={() => void handleBatchGenerateComments()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3.5 text-xs font-bold text-teal-800 shadow-2xs transition hover:bg-teal-50 disabled:opacity-50"
              >
                {batchGenerating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                {batchGenerating
                  ? "Đang lập cả lớp..."
                  : "Tạo nhận xét cả lớp (0đ AI)"}
              </button>

              <button
                type="button"
                onClick={() => setShowPhonesModal(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 text-xs font-bold text-zinc-800 shadow-2xs transition hover:bg-zinc-50"
              >
                <KeyRound className="h-4 w-4 text-teal-700" />
                SĐT &amp; Mã PIN cả lớp
              </button>

              {isPro ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopyZaloGroupMessage()}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
                  >
                    {copiedGroupZalo ? (
                      <>
                        <Check className="h-4 w-4" />
                        Đã chép tin gửi Nhóm Zalo
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Sao chép gửi Nhóm Zalo (1 link)
                      </>
                    )}
                  </button>

                  <a
                    href={`/tra-cuu/${encodeURIComponent(selectedClass.id)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 text-xs font-bold text-sky-800 transition hover:bg-sky-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Mở thử cổng tra cứu
                  </a>
                </>
              ) : (
                <Link
                  href="/pricing"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Mở Link Nhóm Zalo (Gói Pro)
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="print:hidden flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="print:hidden flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {reports.length === 0 ? (
        <section className="bento-card border-dashed px-6 py-14 text-center">
          <Users className="mx-auto h-10 w-10 text-zinc-300" />
          <h2 className="mt-3 text-base font-bold text-zinc-900">
            Lớp {selectedClass.name} chưa có học sinh nào
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Thêm danh sách học sinh để bắt đầu lập phiếu nhận xét phụ huynh.
          </p>
          <Link
            href={`/classes?classId=${encodeURIComponent(selectedClass.id)}`}
            className="desk-button desk-button-primary mt-4 text-xs"
          >
            Thêm học sinh ngay
          </Link>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Cột Trái: Danh sách học sinh */}
          <aside className="print:hidden space-y-3 lg:col-span-4">
            <div className="bento-card overflow-hidden">
              <div className="border-b border-zinc-100 p-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    aria-label="Tìm học sinh trong lớp"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm tên học sinh, tổ..."
                    className="min-h-10 w-full rounded-xl border border-zinc-200 bg-[#f7f8fa] py-2 pr-3 pl-9 text-xs text-zinc-900 outline-none focus:border-teal-500 focus:bg-white"
                  />
                </div>
              </div>

              <ul className="max-h-[680px] divide-y divide-zinc-100 overflow-y-auto">
                {filteredReports.map((item) => {
                  const isActive =
                    activeBundle?.student.id === item.student.id;
                  const hasComment = Boolean(item.savedComment.trim());
                  return (
                    <li key={item.student.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStudentId(item.student.id);
                          setErrorMsg(null);
                          setSuccessMsg(null);
                        }}
                        className={`flex w-full items-center justify-between gap-2.5 px-4 py-3 text-left transition ${
                          isActive
                            ? "bg-teal-50/80 ring-1 ring-inset ring-teal-200"
                            : "hover:bg-[#f7f8fa]"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-zinc-400">
                              {item.student.order_no}.
                            </span>
                            <span className="truncate text-sm font-bold text-zinc-900">
                              {item.student.full_name}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                            {item.student.team_name && (
                              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-semibold text-zinc-600">
                                {item.student.team_name}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-0.5 font-bold text-amber-700">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                              {item.behavior.totalStars}
                            </span>
                            {item.exams.averageScore !== null && (
                              <span className="font-semibold text-teal-700">
                                · TB{" "}
                                {item.exams.averageScore
                                  .toFixed(1)
                                  .replace(".", ",")}
                                đ
                              </span>
                            )}
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            hasComment
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-zinc-100 text-zinc-500"
                          }`}
                        >
                          {hasComment ? "Đã viết" : "Chưa có"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>

          {/* Cột Phải: Phiếu nhận xét + Trợ lý AI + Chia sẻ Zalo */}
          {activeBundle && (
            <section className="space-y-5 lg:col-span-8">
              {/* Khung soạn lời nhận xét + AI */}
              <div className="bento-card print:hidden space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">
                      Soạn lời nhận xét — {activeBundle.student.full_name}
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      Chọn giọng văn rồi bấm tạo mẫu miễn phí (0đ) hoặc nhờ AI
                      viết cá nhân hóa (1 lượt AI).
                      {activeBundle.savedCommentAt && (
                        <span>
                          {" "}
                          · Đã lưu lúc{" "}
                          {formatShortDate(activeBundle.savedCommentAt)}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-bold text-orange-700">
                    {isAdmin ? "AI Vô hạn (Admin)" : `Còn ${aiCredits} lượt AI`}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="comment-tone"
                      className="block text-xs font-bold text-zinc-700"
                    >
                      Giọng văn nhận xét
                    </label>
                    <select
                      id="comment-tone"
                      value={tone}
                      onChange={(e) => setTone(e.target.value as CommentTone)}
                      className="mt-1 min-h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-800 outline-none focus:border-teal-500"
                    >
                      {(Object.keys(COMMENT_TONE_LABELS) as CommentTone[]).map(
                        (key) => (
                          <option key={key} value={key}>
                            {COMMENT_TONE_LABELS[key]}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="ai-extra-note"
                      className="block text-xs font-bold text-zinc-700"
                    >
                      Ghi chú thêm cho AI (không bắt buộc)
                    </label>
                    <input
                      id="ai-extra-note"
                      type="text"
                      maxLength={300}
                      value={extraNote}
                      onChange={(e) => setExtraNote(e.target.value)}
                      placeholder="VD: Em tiến bộ rõ ở phần Hình học, cần viết chữ gọn hơn..."
                      className="mt-1 min-h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 outline-none focus:border-teal-500"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRuleBasedDraft}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 text-xs font-bold text-teal-800 transition hover:bg-teal-100"
                  >
                    <Wand2 className="h-4 w-4" />
                    Tạo mẫu nhanh (0đ AI)
                  </button>

                  <button
                    type="button"
                    disabled={generatingAi}
                    onClick={() => void handleGenerateAiComment()}
                    className="desk-button desk-button-primary text-xs disabled:opacity-50"
                  >
                    {generatingAi ? (
                      <Loader2 className="h-4 w-4 animate-spin text-teal-300" />
                    ) : (
                      <Sparkles className="h-4 w-4 text-teal-300" />
                    )}
                    {generatingAi
                      ? "AI đang viết nhận xét..."
                      : "AI gợi ý cá nhân hóa (1 lượt AI)"}
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="student-comment-textarea"
                    className="sr-only"
                  >
                    Nội dung lời nhận xét gửi phụ huynh
                  </label>
                  <textarea
                    id="student-comment-textarea"
                    rows={4}
                    maxLength={1450}
                    value={activeDraft}
                    onChange={(e) =>
                      updateDraft(activeBundle.student.id, e.target.value)
                    }
                    placeholder="Nhập hoặc bấm 'Tạo mẫu nhanh' / 'AI gợi ý cá nhân hóa' để tạo lời nhận xét gửi phụ huynh..."
                    className="w-full rounded-xl border border-zinc-200 bg-[#f7f8fa] p-3.5 text-sm leading-6 text-zinc-900 outline-none transition focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/15"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveComment()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700 disabled:opacity-50"
                    >
                      <Save className="h-4 w-4" />
                      {saving ? "Đang lưu..." : "Lưu nhận xét"}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyZaloMessage()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-4 text-xs font-bold text-sky-900 transition hover:bg-sky-100"
                    >
                      {copiedZalo ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          Đã sao chép tin nhắn Zalo
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 text-sky-700" />
                          Sao chép gửi Zalo Phụ huynh
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="desk-button text-xs"
                  >
                    <Printer className="h-4 w-4" />
                    In / Lưu PDF phiếu
                  </button>
                </div>
              </div>

              {/* Khung nhập điểm thi giấy bổ sung (kết hợp cùng điểm Thi Online) */}
              <div className="bento-card print:hidden space-y-3.5 p-5">
                <div>
                  <h2 className="text-sm font-bold text-zinc-900">
                    Điểm kiểm tra của {activeBundle.student.full_name} (Thi
                    Online &amp; Thi giấy)
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Điểm từ bài <strong>Thi Online</strong> tự động đổ về (không
                    tính điểm Game chơi vui). Nếu em làm bài{" "}
                    <strong>thi giấy</strong>, thầy cô nhập thêm tại đây để tính
                    vào điểm TB trên phiếu phụ huynh.
                  </p>
                </div>

                <form
                  onSubmit={handleAddPaperScore}
                  className="grid gap-2.5 rounded-xl border border-zinc-200 bg-[#f7f8fa] p-3 sm:grid-cols-12"
                >
                  <input
                    type="text"
                    aria-label="Tên bài kiểm tra thi giấy"
                    maxLength={100}
                    value={paperTitle}
                    onChange={(e) => setPaperTitle(e.target.value)}
                    placeholder="Tên bài thi giấy (VD: Kiểm tra 15 phút Toán)"
                    className="min-h-10 rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 outline-none focus:border-teal-500 sm:col-span-5"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Điểm thi giấy (0 đến 10)"
                    value={paperScore}
                    onChange={(e) => setPaperScore(e.target.value)}
                    placeholder="Điểm (VD: 8,5)"
                    className="min-h-10 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-900 outline-none focus:border-teal-500 sm:col-span-2"
                  />
                  <input
                    type="date"
                    aria-label="Ngày kiểm tra (tùy chọn)"
                    value={paperDate}
                    onChange={(e) => setPaperDate(e.target.value)}
                    className="min-h-10 rounded-xl border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 outline-none focus:border-teal-500 sm:col-span-3"
                  />
                  <button
                    type="submit"
                    disabled={savingPaperScore}
                    className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-zinc-900 px-3 text-xs font-bold text-white transition hover:bg-zinc-800 disabled:opacity-50 sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {savingPaperScore ? "Lưu..." : "Thêm"}
                  </button>
                </form>

                {activeBundle.exams.recentSubmissions.length > 0 && (
                  <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-100">
                    {activeBundle.exams.recentSubmissions.map((sub) => {
                      const isPaper = sub.mode === "paper_exam";
                      return (
                        <li
                          key={sub.id}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                isPaper
                                  ? "bg-indigo-50 text-indigo-700"
                                  : "bg-teal-50 text-teal-800"
                              }`}
                            >
                              {isPaper ? "Thi giấy" : "Thi Online"}
                            </span>
                            <span className="truncate font-semibold text-zinc-800">
                              {sub.exam_title}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-extrabold text-teal-800">
                              {Number(sub.score).toFixed(2).replace(".", ",")}đ
                            </span>
                            {isPaper && (
                              <button
                                type="button"
                                disabled={deletingPaperId === sub.id}
                                onClick={() =>
                                  void handleDeletePaperScore(sub.id)
                                }
                                title="Xóa điểm thi giấy này"
                                aria-label={`Xóa điểm thi giấy ${sub.exam_title}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Khung Link phiếu công khai gửi Zalo (Khóa gói Free / Mở gói Pro-Admin) */}
              <div className="bento-card print:hidden p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                      <FileText className="h-4 w-4 text-teal-600" />
                      Link Phiếu điện tử riêng cho Phụ huynh
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      Phụ huynh bấm link trong Zalo xem ngay bảng sao, điểm thi
                      và lời nhận xét của con mà không cần đăng nhập.
                    </p>
                  </div>
                  {!isPro && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                      <Lock className="h-3.5 w-3.5" />
                      Tính năng gói Pro
                    </span>
                  )}
                </div>

                {isPro && shareUrl ? (
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    {qrDataUrl && (
                      <div className="rounded-xl border border-zinc-200 bg-white p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={qrDataUrl}
                          alt={`Mã QR phiếu của ${activeBundle.student.full_name}`}
                          className="h-24 w-24"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-[#f7f8fa] p-2">
                        <input
                          type="text"
                          readOnly
                          aria-label="Đường link phiếu báo cáo phụ huynh"
                          value={shareUrl}
                          className="min-w-0 flex-1 bg-transparent px-2 text-xs font-semibold text-zinc-800 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCopyParentLink()}
                          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-semibold text-white hover:bg-zinc-800"
                        >
                          {copiedLink ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-teal-400" />
                              Đã chép
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Chép link
                            </>
                          )}
                        </button>
                      </div>
                      <a
                        href={`/parent/${encodeURIComponent(activeShareCode)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Mở xem phiếu như Phụ huynh
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-5 text-amber-900">
                    <p className="min-w-0 flex-1">
                      Link phiếu trực tuyến kèm mã QR cho từng phụ huynh được mở
                      khóa ở <strong>gói Pro</strong>. Ở gói Miễn phí, thầy cô
                      vẫn có thể soạn nhận xét và dùng nút{" "}
                      <strong>Sao chép gửi Zalo Phụ huynh</strong> hoặc{" "}
                      <strong>In / Lưu PDF phiếu</strong> ở trên hoàn toàn miễn
                      phí!
                    </p>
                    <Link
                      href="/pricing"
                      className="inline-flex min-h-9 shrink-0 items-center rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-700"
                    >
                      Xem gói Pro →
                    </Link>
                  </div>
                )}
              </div>

              {/* Bản xem trước Phiếu nhận xét đẹp (dùng luôn khi bấm In / Lưu PDF) */}
              <article className="rounded-2xl border border-teal-200 bg-white p-6 shadow-sm sm:p-7 print:border-zinc-300 print:shadow-none">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-100 pb-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-teal-700">
                      {schoolName || "LớpHọcSố · Phiếu liên lạc điện tử"}
                    </p>
                    <h3 className="mt-1 text-xl font-extrabold tracking-tight text-zinc-900">
                      PHIẾU NHẬN XÉT HỌC TẬP &amp; THI ĐUA
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500">
                      Lớp {selectedClass.name}
                      {selectedClass.grade ? ` · ${selectedClass.grade}` : ""}
                      {selectedClass.school_year
                        ? ` · Năm học ${selectedClass.school_year}`
                        : ""}
                    </p>
                  </div>
                  <div className="rounded-xl bg-teal-50 px-3.5 py-2 text-right">
                    <p className="text-[11px] font-semibold text-teal-700">
                      Học sinh
                    </p>
                    <p className="text-base font-extrabold text-teal-950">
                      {activeBundle.student.full_name}
                    </p>
                    {activeBundle.student.team_name && (
                      <p className="text-[11px] font-semibold text-teal-700">
                        {activeBundle.student.team_name}
                      </p>
                    )}
                  </div>
                </div>

                {/* 3 chỉ số nổi bật */}
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5">
                    <p className="text-[11px] font-semibold text-amber-800">
                      Sao thi đua tích lũy
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-amber-950">
                      <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
                      {activeBundle.behavior.totalStars} sao
                    </p>
                    <p className="mt-0.5 text-[11px] text-amber-800/80">
                      +{activeBundle.behavior.positiveStars} khen · -
                      {activeBundle.behavior.negativeStars} nhắc
                    </p>
                  </div>

                  <div className="rounded-xl border border-teal-200/80 bg-teal-50/60 p-3.5">
                    <p className="text-[11px] font-semibold text-teal-800">
                      Điểm kiểm tra TB
                    </p>
                    <p className="mt-1 text-2xl font-extrabold text-teal-950">
                      {activeBundle.exams.averageScore !== null
                        ? `${activeBundle.exams.averageScore.toFixed(2).replace(".", ",")}/10`
                        : "Chưa có"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-teal-800/80">
                      {activeBundle.exams.count > 0
                        ? `Từ ${activeBundle.exams.count} bài Thi Online & Thi giấy`
                        : "Chưa có bài kiểm tra nào"}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-[#f7f8fa] p-3.5">
                    <p className="text-[11px] font-semibold text-zinc-600">
                      Khen thưởng / Nhắc nhở
                    </p>
                    <p className="mt-1 flex items-center gap-3 text-lg font-extrabold">
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <TrendingUp className="h-4 w-4" />
                        {activeBundle.behavior.positiveCount}
                      </span>
                      <span className="inline-flex items-center gap-1 text-rose-600">
                        <TrendingDown className="h-4 w-4" />
                        {activeBundle.behavior.negativeCount}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      Lượt ghi nhận trên lớp
                    </p>
                  </div>
                </div>

                {/* Lời nhận xét nổi bật */}
                <div className="mt-5 rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/70 to-white p-4 sm:p-5">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-800">
                    <Award className="h-4 w-4 text-teal-600" />
                    Lời nhận xét của Giáo viên
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-zinc-800">
                    {activeDraft.trim() ||
                      "Chưa có lời nhận xét. Thầy cô hãy bấm 'Tạo mẫu nhanh (0đ AI)' hoặc 'AI gợi ý cá nhân hóa' ở khung phía trên."}
                  </p>
                  {teacherName && (
                    <p className="mt-3 text-right text-xs font-bold text-zinc-600">
                      — GV {teacherName}
                    </p>
                  )}
                </div>

                {/* Chi tiết bài kiểm tra & nhật ký gần đây */}
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-zinc-100 bg-[#f7f8fa]/70 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                      Kết quả kiểm tra gần đây
                    </h4>
                    {activeBundle.exams.recentSubmissions.length === 0 ? (
                      <p className="mt-2 text-xs text-zinc-500">
                        Chưa có điểm bài Thi Online hoặc Thi giấy của em.
                      </p>
                    ) : (
                      <ul className="mt-2.5 space-y-2 text-xs">
                        {activeBundle.exams.recentSubmissions
                          .slice(0, 6)
                          .map((sub) => (
                            <li
                              key={sub.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-zinc-100"
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    sub.mode === "paper_exam"
                                      ? "bg-indigo-50 text-indigo-700"
                                      : "bg-teal-50 text-teal-800"
                                  }`}
                                >
                                  {sub.mode === "paper_exam"
                                    ? "Giấy"
                                    : "Online"}
                                </span>
                                <span className="truncate font-semibold text-zinc-800">
                                  {sub.exam_title}
                                </span>
                              </div>
                              <span className="shrink-0 font-extrabold text-teal-700">
                                {Number(sub.score).toFixed(2).replace(".", ",")}
                                đ
                              </span>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-zinc-100 bg-[#f7f8fa]/70 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                      Ghi nhận thi đua gần nhất
                    </h4>
                    {activeBundle.behavior.recentLogs.length === 0 ? (
                      <p className="mt-2 text-xs text-zinc-500">
                        Chưa có lượt cộng/trừ sao nào.
                      </p>
                    ) : (
                      <ul className="mt-2.5 space-y-2 text-xs">
                        {activeBundle.behavior.recentLogs
                          .slice(0, 5)
                          .map((log) => (
                            <li
                              key={log.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-zinc-100"
                            >
                              <span className="truncate text-zinc-700">
                                {log.reason}
                              </span>
                              <span
                                className={`shrink-0 font-extrabold ${
                                  log.points > 0
                                    ? "text-emerald-700"
                                    : "text-rose-600"
                                }`}
                              >
                                {log.points > 0 ? `+${log.points}` : log.points}
                              </span>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                </div>
              </article>
            </section>
          )}
        </div>
      )}

      {/* Modal Quản lý SĐT Phụ huynh & Mã PIN 6 ký tự cho cả lớp */}
      {showPhonesModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/55 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-100 p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  Bảo mật tra cứu cho Phụ huynh · Lớp {selectedClass.name}
                </p>
                <h2 className="mt-0.5 text-lg font-extrabold text-zinc-900">
                  SĐT Phụ huynh &amp; Mã PIN 6 ký tự cả lớp
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Phụ huynh có thể dùng <strong>4 số cuối SĐT</strong> (nếu thầy
                  cô nhập bên dưới) hoặc <strong>Mã PIN 6 ký tự</strong> tự cấp
                  sẵn để mở phiếu của đúng con mình.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng hộp thoại"
                onClick={() => setShowPhonesModal(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Ô dán nhanh danh sách Họ tên + SĐT từ Excel */}
              <div className="rounded-xl border border-zinc-200 bg-[#f7f8fa] p-3.5">
                <p className="text-xs font-bold text-zinc-800">
                  Dán nhanh từ Excel (Họ tên + SĐT mỗi dòng — không bắt buộc)
                </p>
                <textarea
                  rows={2}
                  value={pastePhonesText}
                  onChange={(e) => setPastePhonesText(e.target.value)}
                  placeholder={"VD:\nNguyễn Văn An\t0912345678\nLê Hoàng Cường - 0987654321"}
                  className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-white p-2.5 text-xs text-zinc-900 outline-none focus:border-teal-500"
                />
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleApplyPastedPhones}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-800"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    Khớp tự động vào bảng dưới
                  </button>
                </div>
              </div>

              {/* Bảng SĐT & Mã PIN từng học sinh */}
              <div className="overflow-x-auto rounded-xl border border-zinc-200">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="border-b border-zinc-100 bg-[#f7f8fa] font-semibold text-zinc-500">
                    <tr>
                      <th className="px-3.5 py-2.5">#</th>
                      <th className="px-3.5 py-2.5">Họ và tên</th>
                      <th className="px-3.5 py-2.5">SĐT Phụ huynh (tùy chọn)</th>
                      <th className="px-3.5 py-2.5">Mã PIN 6 ký tự</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {reports.map((r) => (
                      <tr key={r.student.id}>
                        <td className="px-3.5 py-2 text-zinc-500">
                          {r.student.order_no}
                        </td>
                        <td className="px-3.5 py-2 font-bold text-zinc-900">
                          {r.student.full_name}
                        </td>
                        <td className="px-3.5 py-2">
                          <input
                            type="tel"
                            aria-label={`SĐT phụ huynh của ${r.student.full_name}`}
                            value={phoneDrafts[r.student.id] ?? ""}
                            onChange={(e) =>
                              setPhoneDrafts((prev) => ({
                                ...prev,
                                [r.student.id]: e.target.value,
                              }))
                            }
                            placeholder="VD: 0912345678"
                            className="min-h-9 w-full max-w-[180px] rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-900 outline-none focus:border-teal-500"
                          />
                        </td>
                        <td className="px-3.5 py-2">
                          <span className="inline-block rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 font-mono text-xs font-extrabold text-teal-900">
                            {r.lookupPin}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-zinc-100 bg-[#f7f8fa] px-5 py-3.5">
              <button
                type="button"
                onClick={handlePrintPinSlips}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 text-xs font-bold text-zinc-800 hover:bg-zinc-50"
              >
                <Printer className="h-4 w-4 text-teal-700" />
                In phiếu cắt Mã PIN cả lớp
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPhonesModal(false)}
                  className="min-h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={savingPhones}
                  onClick={() => void handleSaveParentPhones()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-600 px-5 text-xs font-bold text-white shadow-xs hover:bg-teal-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {savingPhones ? "Đang lưu..." : "Lưu danh sách SĐT"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

