"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  FileCheck2,
  Lock,
  Send,
  Timer,
  User,
  XCircle,
} from "lucide-react";
import { MathText } from "@/components/exams/MathText";
import { QUESTION_TYPE_LABELS } from "@/lib/exams/matrix";
import type {
  LiveSubmittedAnswer,
  StudentQuestionReviewItem,
} from "@/lib/game/liveGame";
import type {
  HomeworkClassTeamOption,
  StudentSafeHomeworkQuestion,
} from "@/lib/exams/onlineHomework";

export interface PublicOnlineExamInfo {
  id?: string;
  title: string;
  subject: string;
  grade: string;
  shareCode: string;
  durationMinutes: number;
  deadlineAt: string | null;
  instructions: string;
  showReviewAfterSubmit: boolean;
  linkedClassName?: string | null;
  classTeamOptions?: HomeworkClassTeamOption[];
  defaultClassTeam?: string;
}

interface SubmittedResult {
  submissionId: string;
  submittedAt: string;
  score: number;
  correctCount: number;
  totalGradable: number;
  earnedPoints: number;
  totalGradablePoints: number;
  durationSeconds: number;
  showReviewAfterSubmit: boolean;
  reviewItems: StudentQuestionReviewItem[];
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatDurationVi(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return m > 0 ? `${m} phút ${s} giây` : `${s} giây`;
}

function formatDeadlineVi(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

type TfDraft = [boolean | null, boolean | null, boolean | null, boolean | null];

const OPTION_KEYS = ["A", "B", "C", "D"] as const;
const STATEMENT_KEYS = ["a", "b", "c", "d"] as const;

function isQuestionAnswered(
  q: StudentSafeHomeworkQuestion,
  mcAnswers: Record<string, number>,
  tfDrafts: Record<string, TfDraft>,
  shortAnswers: Record<string, string>,
  essays: Record<string, string>
): boolean {
  if (q.question_type === "essay") {
    return Boolean((essays[q.id] ?? "").trim());
  }
  if (q.question_type === "multiple_choice") {
    return typeof mcAnswers[q.id] === "number";
  }
  if (q.question_type === "true_false_4") {
    const draft = tfDrafts[q.id];
    return Boolean(draft && draft.every((v) => typeof v === "boolean"));
  }
  if (q.question_type === "short_answer") {
    return Boolean((shortAnswers[q.id] ?? "").trim());
  }
  return false;
}

export function StudentOnlineTest({
  state,
  exam,
  questions,
}: {
  state: "open" | "closed" | "expired" | "not_found";
  exam?: PublicOnlineExamInfo;
  questions: StudentSafeHomeworkQuestion[];
}) {
  const [liveState, setLiveState] = useState<
    "open" | "closed" | "expired" | "not_found"
  >(state);
  const [phase, setPhase] = useState<"intro" | "taking" | "submitted">("intro");
  const [studentName, setStudentName] = useState("");
  const [className, setClassName] = useState(
    () => exam?.defaultClassTeam ?? ""
  );
  const [introError, setIntroError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const [mcAnswers, setMcAnswers] = useState<Record<string, number>>({});
  const [tfDrafts, setTfDrafts] = useState<Record<string, TfDraft>>({});
  const [shortAnswers, setShortAnswers] = useState<Record<string, string>>({});
  const [essayResponses, setEssayResponses] = useState<Record<string, string>>(
    {}
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    (exam?.durationMinutes ?? 45) * 60
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [blockedSubmitModal, setBlockedSubmitModal] = useState<{
    code: "EXAM_CLOSED" | "EXAM_EXPIRED";
    title: string;
    message: string;
  } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<SubmittedResult | null>(null);

  const startedAtMsRef = useRef<number>(0);
  const endsAtMsRef = useRef<number>(0);
  const autoSubmittedRef = useRef<boolean>(false);

  const gradableCount = useMemo(
    () => questions.filter((q) => q.question_type !== "essay").length,
    [questions]
  );
  const essayCount = questions.length - gradableCount;

  const answeredCount = useMemo(
    () =>
      questions.filter((q) =>
        isQuestionAnswered(q, mcAnswers, tfDrafts, shortAnswers, essayResponses)
      ).length,
    [questions, mcAnswers, tfDrafts, shortAnswers, essayResponses]
  );

  const unansweredGradableCount = useMemo(
    () =>
      questions.filter(
        (q) =>
          q.question_type !== "essay" &&
          !isQuestionAnswered(
            q,
            mcAnswers,
            tfDrafts,
            shortAnswers,
            essayResponses
          )
      ).length,
    [questions, mcAnswers, tfDrafts, shortAnswers, essayResponses]
  );

  const buildSubmittedAnswers = useCallback((): Record<
    string,
    LiveSubmittedAnswer
  > => {
    const out: Record<string, LiveSubmittedAnswer> = {};
    for (const q of questions) {
      if (q.question_type === "multiple_choice") {
        const idx = mcAnswers[q.id];
        if (typeof idx === "number") {
          out[q.id] = { type: "multiple_choice", selectedIndex: idx };
        }
      } else if (q.question_type === "true_false_4") {
        const draft = tfDrafts[q.id];
        if (draft && draft.every((v) => typeof v === "boolean")) {
          out[q.id] = {
            type: "true_false_4",
            choices: [
              Boolean(draft[0]),
              Boolean(draft[1]),
              Boolean(draft[2]),
              Boolean(draft[3]),
            ],
          };
        }
      } else if (q.question_type === "short_answer") {
        const text = (shortAnswers[q.id] ?? "").trim();
        if (text) {
          out[q.id] = { type: "short_answer", text };
        }
      }
    }
    return out;
  }, [questions, mcAnswers, tfDrafts, shortAnswers]);

  const submitExam = useCallback(
    async (isAutoTimeout = false) => {
      if (!exam || submitting) return;
      setSubmitting(true);
      setSubmitError(null);
      setConfirmOpen(false);

      const elapsedSec =
        startedAtMsRef.current > 0
          ? Math.max(
              1,
              Math.round((new Date().getTime() - startedAtMsRef.current) / 1000)
            )
          : exam.durationMinutes * 60;

      try {
        const res = await fetch(
          `/api/test/${encodeURIComponent(exam.shareCode)}/submit`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              studentName: studentName.trim(),
              className: className.trim(),
              answers: buildSubmittedAnswers(),
              essayResponses,
              durationSeconds: isAutoTimeout
                ? exam.durationMinutes * 60
                : elapsedSec,
            }),
          }
        );

        const data = (await res.json().catch(() => ({}))) as SubmittedResult & {
          error?: string;
          code?: string;
        };
        if (!res.ok) {
          const message =
            data.error ?? "Không thể nộp bài lúc này. Em hãy thử lại nhé!";
          setSubmitError(message);

          if (
            res.status === 403 ||
            data.code === "EXAM_CLOSED" ||
            data.code === "EXAM_EXPIRED"
          ) {
            const isExpired = data.code === "EXAM_EXPIRED";
            setBlockedSubmitModal({
              code: isExpired ? "EXAM_EXPIRED" : "EXAM_CLOSED",
              title: isExpired
                ? "Bài thi đã quá hạn nộp"
                : "Giáo viên đã đóng nhận bài",
              message,
            });
          }

          setSubmitting(false);
          return;
        }

        setBlockedSubmitModal(null);
        setResult(data);
        setPhase("submitted");
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } catch {
        setSubmitError("Mất kết nối mạng khi nộp bài. Em hãy bấm Nộp lại nhé!");
      } finally {
        setSubmitting(false);
      }
    },
    [
      buildSubmittedAnswers,
      className,
      essayResponses,
      exam,
      studentName,
      submitting,
    ]
  );

  // Đồng hồ đếm ngược tự động nộp khi hết giờ
  useEffect(() => {
    if (phase !== "taking") return;
    const timer = window.setInterval(() => {
      const left = Math.max(
        0,
        Math.ceil((endsAtMsRef.current - new Date().getTime()) / 1000)
      );
      setRemainingSeconds(left);
      if (left <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void submitExam(true);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, submitExam]);

  async function handleStartExam(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = studentName.trim();
    if (cleaned.length < 2) {
      setIntroError("Em hãy nhập đầy đủ họ và tên (ít nhất 2 ký tự) nhé.");
      return;
    }
    if (!exam || starting) return;

    setStarting(true);
    setIntroError(null);

    try {
      // Kiểm tra lại trạng thái mở/đóng trực tiếp trên server trước khi cho vào làm bài
      const checkRes = await fetch(
        `/api/test/${encodeURIComponent(exam.shareCode)}`,
        { cache: "no-store" }
      );
      const checkData = (await checkRes.json().catch(() => ({}))) as {
        state?: "open" | "closed" | "expired";
      };
      if (checkData.state === "closed" || checkData.state === "expired") {
        setLiveState(checkData.state);
        setStarting(false);
        return;
      }
      if (checkRes.status === 404) {
        setLiveState("not_found");
        setStarting(false);
        return;
      }
    } catch {
      // Nếu mất mạng tạm thời vẫn báo lỗi nhẹ thay vì kẹt
      setIntroError("Không kiểm tra được trạng thái đề thi. Em hãy thử lại nhé!");
      setStarting(false);
      return;
    }

    const now = new Date().getTime();
    startedAtMsRef.current = now;
    endsAtMsRef.current = now + exam.durationMinutes * 60 * 1000;
    autoSubmittedRef.current = false;
    setRemainingSeconds(exam.durationMinutes * 60);
    setStarting(false);
    setPhase("taking");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleSelectMcq(questionId: string, optionIdx: number) {
    setMcAnswers((prev) => ({
      ...prev,
      [questionId]: optionIdx,
    }));
  }

  function handleToggleTf(questionId: string, stIdx: number, value: boolean) {
    setTfDrafts((prev) => {
      const existing: TfDraft = prev[questionId]
        ? [...prev[questionId]]
        : [null, null, null, null];
      existing[stIdx] = value;
      return {
        ...prev,
        [questionId]: existing,
      };
    });
  }

  function handleShortAnswerChange(questionId: string, text: string) {
    setShortAnswers((prev) => ({
      ...prev,
      [questionId]: text,
    }));
  }

  function handleRequestSubmit() {
    if (unansweredGradableCount > 0) {
      setConfirmOpen(true);
      return;
    }
    void submitExam(false);
  }

  // Trạng thái không tồn tại / đã đóng / quá hạn
  if (liveState !== "open" || !exam) {
    const title =
      liveState === "not_found"
        ? "Không tìm thấy bài thi Online"
        : liveState === "expired"
          ? "Bài thi đã hết hạn nộp"
          : "Bài thi hiện đang đóng";
    const desc =
      liveState === "not_found"
        ? "Đường link bài thi không đúng hoặc đã bị xóa. Em hãy kiểm tra lại link thầy cô gửi nhé."
        : liveState === "expired"
          ? `Hạn nộp bài (${formatDeadlineVi(exam?.deadlineAt ?? null)}) đã qua. Hãy liên hệ thầy cô nếu cần gia hạn.`
          : "Thầy cô chưa mở hoặc đã khóa nhận bài cho đề thi này.";

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f8fa] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-zinc-900">{title}</h1>
          {exam?.title && (
            <p className="mt-1.5 text-sm font-semibold text-teal-700">
              {exam.title}
            </p>
          )}
          <p className="mt-2 text-sm leading-6 text-zinc-500">{desc}</p>
        </div>
      </div>
    );
  }

  // Màn hình đã nộp bài & xem điểm
  if (phase === "submitted" && result) {
    const scoreTone =
      result.score >= 8
        ? "text-emerald-600"
        : result.score >= 5
          ? "text-teal-700"
          : "text-amber-600";

    return (
      <div className="min-h-screen bg-[#f7f8fa] px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm sm:p-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
              <FileCheck2 className="h-7 w-7" />
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-teal-700">
              Đã nộp bài thành công
            </p>
            <h1 className="mt-1 text-xl font-bold text-zinc-900 sm:text-2xl">
              {exam.title}
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              Học sinh:{" "}
              <strong className="text-zinc-800">{studentName.trim()}</strong>
              {className.trim() ? ` · Lớp/Tổ: ${className.trim()}` : ""}
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-zinc-100 bg-[#f7f8fa] p-4">
                <p className="text-xs font-semibold text-zinc-500">
                  Điểm tự chấm (thang 10)
                </p>
                <p className={`mt-1 text-3xl font-extrabold ${scoreTone}`}>
                  {result.score.toFixed(2).replace(".", ",")}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-100 bg-[#f7f8fa] p-4">
                <p className="text-xs font-semibold text-zinc-500">
                  Số câu đúng hoàn toàn
                </p>
                <p className="mt-1 text-2xl font-extrabold text-zinc-900">
                  {result.correctCount} / {result.totalGradable}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-100 bg-[#f7f8fa] p-4">
                <p className="text-xs font-semibold text-zinc-500">
                  Thời gian làm bài
                </p>
                <p className="mt-1 text-xl font-bold text-zinc-900">
                  {formatDurationVi(result.durationSeconds)}
                </p>
              </div>
            </div>

            {essayCount > 0 && (
              <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                Điểm trên được hệ thống tự chấm cho {gradableCount} câu trắc
                nghiệm / đúng-sai / trả lời ngắn. Phần bài làm tự luận (
                {essayCount} câu) đã được lưu gửi thầy cô xem thêm.
              </p>
            )}
          </section>

          {result.showReviewAfterSubmit && result.reviewItems.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-zinc-900">
                Xem lại đáp án &amp; lời giải chi tiết
              </h2>
              {result.reviewItems.map((item) => (
                <article
                  key={item.questionId}
                  className={`rounded-2xl border bg-white p-5 shadow-sm ${
                    item.isCorrect ? "border-emerald-200" : "border-rose-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-zinc-900 px-2.5 py-0.5 text-xs font-bold text-white">
                        Câu {item.index + 1}
                      </span>
                      <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600">
                        {QUESTION_TYPE_LABELS[item.questionType].short}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        item.isCorrect
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {item.isCorrect ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {item.isCorrect
                        ? "Đúng"
                        : item.answered
                          ? item.accuracy > 0
                            ? `Đúng ${Math.round(item.accuracy * 100)}%`
                            : "Chưa đúng"
                          : "Bỏ trống"}
                    </span>
                  </div>

                  <div className="mt-3 text-sm leading-6 text-zinc-900">
                    <MathText text={item.content} />
                  </div>

                  <div className="mt-3 rounded-xl bg-[#f7f8fa] p-3 text-xs">
                    <span className="font-semibold text-zinc-500">
                      Đáp án đúng:{" "}
                    </span>
                    <span className="font-bold text-teal-800">
                      <MathText text={item.correctAnswerText} />
                    </span>
                  </div>

                  {item.explanation && (
                    <div className="mt-2.5 rounded-xl border border-teal-100 bg-teal-50/50 px-3.5 py-2.5 text-xs leading-5 text-teal-950">
                      <span className="font-bold">Giải thích: </span>
                      <MathText text={item.explanation} />
                    </div>
                  )}
                </article>
              ))}
            </section>
          ) : (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-center text-sm text-zinc-500">
              Kết quả đã được gửi tới thầy cô. Đáp án chi tiết đang được ẩn theo
              cài đặt của bài kiểm tra.
            </div>
          )}
        </div>
      </div>
    );
  }

  // Màn hình giới thiệu & nhập tên trước khi bấm Bắt đầu
  if (phase === "intro") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f8fa] px-4 py-10">
        <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-700">
            <BookOpen className="h-4 w-4" />
            LớpHọcSố · Bài thi Online
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-zinc-900">
            {exam.title}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {[exam.subject, exam.grade].filter(Boolean).join(" · ") ||
              "Bài kiểm tra trực tuyến"}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-zinc-100 bg-[#f7f8fa] p-4 text-xs">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-teal-600" />
              <div>
                <p className="text-zinc-500">Thời gian làm bài</p>
                <p className="font-bold text-zinc-900">
                  {exam.durationMinutes} phút
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-teal-600" />
              <div>
                <p className="text-zinc-500">Số lượng câu hỏi</p>
                <p className="font-bold text-zinc-900">
                  {questions.length} câu
                  {essayCount > 0 ? ` (${essayCount} tự luận)` : ""}
                </p>
              </div>
            </div>
            {exam.deadlineAt && (
              <div className="col-span-2 border-t border-zinc-200/80 pt-2.5 text-zinc-600">
                Hạn chót nộp bài:{" "}
                <strong className="text-zinc-900">
                  {formatDeadlineVi(exam.deadlineAt)}
                </strong>
              </div>
            )}
          </div>

          {exam.instructions && (
            <div className="mt-4 rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-3 text-xs leading-5 text-teal-950">
              <p className="font-bold">Dặn dò của thầy cô:</p>
              <p className="mt-1 whitespace-pre-wrap">{exam.instructions}</p>
            </div>
          )}

          <form onSubmit={handleStartExam} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="student-name"
                className="block text-xs font-bold text-zinc-700"
              >
                Họ và tên học sinh <span className="text-rose-500">*</span>
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  id="student-name"
                  type="text"
                  required
                  maxLength={60}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Minh Anh"
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-zinc-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="student-class"
                  className="block text-xs font-bold text-zinc-700"
                >
                  {exam.classTeamOptions && exam.classTeamOptions.length > 0
                    ? exam.linkedClassName
                      ? `Chọn Tổ của lớp ${exam.linkedClassName}`
                      : "Chọn Lớp / Tổ"
                    : "Lớp / Tổ (không bắt buộc)"}
                </label>
                {exam.linkedClassName && (
                  <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                    Lớp {exam.linkedClassName}
                  </span>
                )}
              </div>

              {exam.classTeamOptions && exam.classTeamOptions.length > 0 ? (
                <>
                  <select
                    id="student-class"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm font-medium text-zinc-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                  >
                    {!exam.defaultClassTeam && (
                      <option value="">-- Chọn lớp / tổ --</option>
                    )}
                    {(() => {
                      const hasGroups = exam.classTeamOptions.some((o) =>
                        Boolean(o.groupLabel)
                      );
                      if (!hasGroups) {
                        return exam.classTeamOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ));
                      }
                      const groups = new Map<string, HomeworkClassTeamOption[]>();
                      for (const opt of exam.classTeamOptions) {
                        const key = opt.groupLabel ?? "Khác";
                        const arr = groups.get(key) ?? [];
                        arr.push(opt);
                        groups.set(key, arr);
                      }
                      return Array.from(groups.entries()).map(([group, opts]) => (
                        <optgroup key={group} label={group}>
                          {opts.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                      ));
                    })()}
                  </select>
                  {exam.classTeamOptions.length === 1 && (
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Đề thi gắn với lớp {exam.linkedClassName} (chưa chia tổ).
                    </p>
                  )}
                </>
              ) : (
                <input
                  id="student-class"
                  type="text"
                  maxLength={40}
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Ví dụ: 8A1 hoặc Tổ 2"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                />
              )}
            </div>

            {introError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{introError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={questions.length === 0 || starting}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
            >
              {starting
                ? "Đang kiểm tra đề thi..."
                : `Bắt đầu làm bài (${exam.durationMinutes} phút)`}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Màn hình đang làm bài thi Online
  const timerTone =
    remainingSeconds <= 60
      ? "border-rose-300 bg-rose-50 text-rose-700"
      : remainingSeconds <= 300
        ? "border-amber-300 bg-amber-50 text-amber-800"
        : "border-teal-200 bg-teal-50 text-teal-800";

  return (
    <div className="min-h-screen bg-[#f7f8fa] pb-24">
      {/* Thanh đếm giờ cố định phía trên */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold text-zinc-900 sm:text-base">
              {exam.title}
            </h1>
            <p className="truncate text-xs text-zinc-500">
              {studentName.trim()}
              {className.trim() ? ` · ${className.trim()}` : ""} · Đã làm{" "}
              <strong className="text-teal-700">
                {answeredCount}/{questions.length}
              </strong>{" "}
              câu
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-extrabold tabular-nums ${timerTone}`}
            >
              <Timer className="h-4 w-4" />
              <span>{formatClock(remainingSeconds)}</span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleRequestSubmit}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? "Đang chấm..." : "Nộp bài"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-5 sm:px-6">
        {submitError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Thanh chuyển nhanh từng câu */}
        <nav
          aria-label="Chuyển nhanh câu hỏi"
          className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm"
        >
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Danh sách câu hỏi
          </p>
          <div className="flex flex-wrap gap-1.5">
            {questions.map((q, idx) => {
              const done = isQuestionAnswered(
                q,
                mcAnswers,
                tfDrafts,
                shortAnswers,
                essayResponses
              );
              return (
                <a
                  key={q.id}
                  href={`#q-${idx + 1}`}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold transition ${
                    done
                      ? "bg-teal-600 text-white"
                      : "border border-zinc-200 bg-[#f7f8fa] text-zinc-600 hover:border-teal-400"
                  }`}
                >
                  {idx + 1}
                </a>
              );
            })}
          </div>
        </nav>

        {/* Danh sách các câu hỏi */}
        {questions.map((q, idx) => (
          <section
            key={q.id}
            id={`q-${idx + 1}`}
            className="scroll-mt-24 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-bold text-white">
                  Câu {idx + 1}
                </span>
                <span className="rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
                  {QUESTION_TYPE_LABELS[q.question_type].short}
                </span>
                {q.topic && (
                  <span className="text-xs text-zinc-500">· {q.topic}</span>
                )}
              </div>
              <span className="text-xs font-semibold text-zinc-500">
                {q.points} điểm
              </span>
            </div>

            <div className="mt-3.5 text-base leading-7 font-medium text-zinc-900">
              <MathText text={q.content} />
            </div>

            {q.imageUrl && (
              <figure className="mt-4 flex flex-col items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={q.imageUrl}
                  alt={q.imageCaption || `Hình minh họa câu ${idx + 1}`}
                  className="max-h-72 rounded-xl border border-zinc-200 object-contain"
                />
                {q.imageCaption && (
                  <figcaption className="mt-1.5 text-xs italic text-zinc-500">
                    {q.imageCaption}
                  </figcaption>
                )}
              </figure>
            )}

            {/* Dạng 1: Trắc nghiệm A/B/C/D */}
            {q.question_type === "multiple_choice" && q.options && (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {q.options.map((optText, optIdx) => {
                  const selected = mcAnswers[q.id] === optIdx;
                  const letter = OPTION_KEYS[optIdx] ?? String(optIdx + 1);
                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => handleSelectMcq(q.id, optIdx)}
                      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                        selected
                          ? "border-teal-600 bg-teal-50/80 text-teal-950 ring-2 ring-teal-500/20"
                          : "border-zinc-200 bg-white text-zinc-800 hover:border-teal-300 hover:bg-[#f7f8fa]"
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                          selected
                            ? "bg-teal-600 text-white"
                            : "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="pt-0.5 leading-6">
                        <MathText text={optText} />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Dạng 2: Đúng / Sai 4 nhận định */}
            {q.question_type === "true_false_4" && q.statements && (
              <div className="mt-4 space-y-2.5">
                {q.statements.map((stText, stIdx) => {
                  const val = tfDrafts[q.id]?.[stIdx] ?? null;
                  const label = STATEMENT_KEYS[stIdx] ?? String(stIdx + 1);
                  return (
                    <div
                      key={label}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1 text-sm text-zinc-900">
                        <span className="mr-1.5 font-bold text-teal-700">
                          {label})
                        </span>
                        <MathText text={stText} />
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleTf(q.id, stIdx, true)}
                          className={`min-h-9 rounded-lg px-3.5 text-xs font-bold transition ${
                            val === true
                              ? "bg-emerald-600 text-white shadow-sm"
                              : "border border-zinc-200 bg-white text-zinc-700 hover:border-emerald-400"
                          }`}
                        >
                          Đúng
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleTf(q.id, stIdx, false)}
                          className={`min-h-9 rounded-lg px-3.5 text-xs font-bold transition ${
                            val === false
                              ? "bg-rose-600 text-white shadow-sm"
                              : "border border-zinc-200 bg-white text-zinc-700 hover:border-rose-400"
                          }`}
                        >
                          Sai
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Dạng 3: Trả lời ngắn */}
            {q.question_type === "short_answer" && (
              <div className="mt-4">
                <input
                  type="text"
                  value={shortAnswers[q.id] ?? ""}
                  onChange={(e) => handleShortAnswerChange(q.id, e.target.value)}
                  placeholder="Nhập đáp án ngắn của em (ví dụ: 42 hoặc -3,5)..."
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-[#f7f8fa] px-4 py-2.5 text-sm font-medium text-zinc-900 outline-none transition focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/15"
                />
              </div>
            )}

            {/* Dạng 4: Tự luận */}
            {q.question_type === "essay" && (
              <div className="mt-4 space-y-2">
                <p className="text-xs text-amber-700">
                  Câu tự luận — em có thể gõ phần trình bày vào ô dưới để thầy cô
                  xem lại (không tính vào điểm tự chấm).
                </p>
                <textarea
                  rows={4}
                  value={essayResponses[q.id] ?? ""}
                  onChange={(e) =>
                    setEssayResponses((prev) => ({
                      ...prev,
                      [q.id]: e.target.value,
                    }))
                  }
                  placeholder="Nhập lời giải tự luận của em..."
                  className="w-full rounded-xl border border-zinc-200 bg-[#f7f8fa] px-4 py-3 text-sm text-zinc-900 outline-none transition focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/15"
                />
              </div>
            )}
          </section>
        ))}

        {/* Thông báo lỗi ngay phía trên nút nộp bài cuối trang để không bị khuất màn hình */}
        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Nút nộp bài cuối trang */}
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={submitting}
            onClick={handleRequestSubmit}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-teal-600 px-8 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {submitting ? "Đang chấm bài..." : "Hoàn thành & Nộp bài"}
          </button>
        </div>
      </main>

      {/* Modal thông báo rõ ràng khi giáo viên đã đóng nhận bài / quá hạn lúc học sinh bấm Nộp bài */}
      {blockedSubmitModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-rose-600">
                  Không thể nộp bài
                </p>
                <h2 className="text-lg font-bold text-zinc-900">
                  {blockedSubmitModal.title}
                </h2>
              </div>
            </div>
            <p className="mt-3 text-sm leading-6 text-zinc-600">
              {blockedSubmitModal.message}
            </p>
            <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-900">
              Bài làm của em vẫn đang được giữ nguyên trên màn hình. Nếu thầy cô
              mở lại nhận bài, em hãy bấm <strong>Thử nộp lại</strong> ngay mà
              không cần làm lại từ đầu.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBlockedSubmitModal(null)}
                className="min-h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
              >
                Đóng thông báo
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setBlockedSubmitModal(null);
                  void submitExam(false);
                }}
                className="min-h-10 rounded-xl bg-teal-600 px-4 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {submitting ? "Đang thử lại..." : "Thử nộp lại"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xác nhận nếu còn câu chưa trả lời */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-zinc-900">
              Vẫn còn {unansweredGradableCount} câu chưa làm xong
            </h2>
            <p className="mt-2 text-sm leading-6 text-zinc-600">
              Em vẫn còn{" "}
              <strong>{unansweredGradableCount} câu tự chấm</strong> chưa điền
              hoặc chưa chọn đủ ý. Em muốn quay lại kiểm tra hay nộp bài luôn?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
              >
                Quay lại làm tiếp
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitExam(false)}
                className="min-h-10 rounded-xl bg-teal-600 px-4 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                Xác nhận nộp bài
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
