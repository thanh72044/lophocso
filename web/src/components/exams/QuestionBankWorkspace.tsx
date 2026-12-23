"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  COGNITIVE_LEVELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  formatScoreVi,
  getActiveQuestionTypes,
  getCognitiveLabels,
  getCognitiveSelectLabels,
  type CognitiveLevel,
  type ExamMatrixConfig,
  type QuestionType,
} from "@/lib/exams/matrix";
import {
  OPTION_LETTERS,
  STATEMENT_LETTERS,
  calculateQuestionBankStats,
  createDefaultAnswerData,
  extractQuestionImage,
  normalizeAnswerData,
  normalizeQuestionRow,
  type EssayAnswerData,
  type ExamQuestionRecord,
  type MultipleChoiceAnswerData,
  type QuestionDraftInput,
  type ShortAnswerData,
  type TrueFalse4AnswerData,
} from "@/lib/exams/questions";
import { GRADE_GROUPS } from "@/lib/constants/grades";
import { getSubjectOptionsForGrade } from "@/lib/profile/teachingDefaults";
import { MathText } from "./MathText";
import { QuestionEditorModal } from "./QuestionEditorModal";
import { ExamExportModal } from "./ExamExportModal";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  CopyPlus,
  Download,
  FileSpreadsheet,
  Gamepad2,
  Globe,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Tv,
  Users,
} from "lucide-react";

interface ExamSummaryPayload {
  id: string;
  title: string;
  subject: string;
  grade: string;
  durationMinutes: number;
  linkedClassName: string;
  matrix: ExamMatrixConfig;
}

const TEXTBOOK_OPTIONS = [
  "Chung theo Chương trình GDPT 2018",
  "Kết nối tri thức với cuộc sống",
  "Chân trời sáng tạo",
  "Cánh Diều",
] as const;

const AI_STYLE_CHIPS = [
  "Bám sát kiến thức cơ bản",
  "Gắn tình huống thực tế",
  "Ưu tiên tính toán / công thức",
  "Ngắn gọn, dễ hiểu",
] as const;

const MAX_QUESTIONS_PER_CREDIT = 8;

interface QuestionBankWorkspaceProps {
  userId: string;
  exam: ExamSummaryPayload;
  initialQuestions: ExamQuestionRecord[];
  isAdmin: boolean;
  isPro?: boolean;
  maxExamVariants?: number;
  initialAiCredits: number;
}

export function QuestionBankWorkspace({
  userId,
  exam,
  initialQuestions,
  isAdmin,
  isPro = isAdmin,
  maxExamVariants = isPro ? 12 : 2,
  initialAiCredits,
}: QuestionBankWorkspaceProps) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [questions, setQuestions] =
    useState<ExamQuestionRecord[]>(initialQuestions);
  const [aiCredits, setAiCredits] = useState<number>(initialAiCredits);

  // Bộ lọc
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | QuestionType>("ALL");
  const [levelFilter, setLevelFilter] = useState<"ALL" | CognitiveLevel>("ALL");
  const [topicFilter, setTopicFilter] = useState<string>("ALL");

  // Panel AI sinh câu hỏi
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiMode, setAiMode] = useState<"missing" | "custom">("missing");
  const [aiGrade, setAiGrade] = useState<string>(() => exam.grade || "Lớp 8");
  const [aiSubject, setAiSubject] = useState<string>(() => exam.subject || "");
  const [aiTextbook, setAiTextbook] = useState<string>(TEXTBOOK_OPTIONS[0]);
  const [aiStyleTags, setAiStyleTags] = useState<string[]>([]);
  const [aiCustomCount, setAiCustomCount] = useState<number>(5);
  const [aiCustomTopic, setAiCustomTopic] = useState<string>(
    () => exam.matrix.topics[0]?.topic.trim() || ""
  );
  const [aiCustomType, setAiCustomType] =
    useState<QuestionType>("multiple_choice");
  const [aiCustomLevel, setAiCustomLevel] =
    useState<CognitiveLevel>("nhan_biet");
  const [aiExtraPrompt, setAiExtraPrompt] = useState("");
  const [generatingAi, setGeneratingAi] = useState(false);

  // Đổi số / tạo câu tương tự cho từng câu
  const [variantBusyId, setVariantBusyId] = useState<string | null>(null);

  // Modal thêm / sửa câu hỏi thủ công
  const [editorState, setEditorState] = useState<{
    mode: "create" | "edit";
    questionId?: string;
    draft: QuestionDraftInput;
  } | null>(null);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const activeTypes = useMemo(
    () => getActiveQuestionTypes(exam.matrix),
    [exam.matrix]
  );
  const levelLabels = useMemo(
    () => getCognitiveLabels(exam.matrix.standard),
    [exam.matrix.standard]
  );
  const levelSelectLabels = useMemo(
    () => getCognitiveSelectLabels(exam.matrix.standard),
    [exam.matrix.standard]
  );
  const stats = useMemo(
    () => calculateQuestionBankStats(questions, exam.matrix),
    [questions, exam.matrix]
  );

  const topicOptions = useMemo(() => {
    const set = new Set<string>();
    for (const row of exam.matrix.topics) {
      const name = row.topic.trim() || row.content.trim();
      if (name) set.add(name);
    }
    for (const q of questions) {
      if (q.topic?.trim()) set.add(q.topic.trim());
    }
    return Array.from(set);
  }, [exam.matrix.topics, questions]);

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return questions.filter((item) => {
      if (typeFilter !== "ALL" && item.question_type !== typeFilter)
        return false;
      if (levelFilter !== "ALL" && item.cognitive_level !== levelFilter)
        return false;
      if (
        topicFilter !== "ALL" &&
        (item.topic ?? "").trim() !== topicFilter
      ) {
        return false;
      }
      if (
        q &&
        !item.content.toLowerCase().includes(q) &&
        !(item.topic ?? "").toLowerCase().includes(q) &&
        !(item.explanation ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [questions, searchQuery, typeFilter, levelFilter, topicFilter]);

  function openCreateModal(defaultType?: QuestionType) {
    const type = defaultType ?? activeTypes[0] ?? "multiple_choice";
    const defaultPts = exam.matrix.pointsPerQuestion[type] || 0.25;
    setEditorState({
      mode: "create",
      draft: {
        topic: topicOptions[0] ?? "",
        question_type: type,
        cognitive_level: "nhan_biet",
        points: defaultPts,
        content: "",
        answer_data: createDefaultAnswerData(type),
        explanation: "",
      },
    });
  }

  function openEditModal(item: ExamQuestionRecord) {
    setEditorState({
      mode: "edit",
      questionId: item.id,
      draft: {
        topic: item.topic ?? "",
        question_type: item.question_type,
        cognitive_level: item.cognitive_level,
        points: item.points,
        content: item.content,
        answer_data: normalizeAnswerData(item.question_type, item.answer_data),
        explanation: item.explanation ?? "",
      },
    });
  }

  async function handleSaveQuestion(draft: QuestionDraftInput) {
    if (!editorState) return;
    setSavingQuestion(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      if (editorState.mode === "create") {
        const nextSort =
          questions.reduce((max, item) => Math.max(max, item.sort_order), 0) +
          1;
        const { data, error } = await supabase
          .from("exam_questions")
          .insert({
            exam_id: exam.id,
            user_id: userId,
            topic: draft.topic,
            question_type: draft.question_type,
            cognitive_level: draft.cognitive_level,
            points: draft.points,
            content: draft.content,
            answer_data: draft.answer_data,
            explanation: draft.explanation || null,
            sort_order: nextSort,
          })
          .select("*")
          .single();

        if (error) {
          setErrorMsg("Không lưu được câu hỏi mới: " + error.message);
          return;
        }

        const created = normalizeQuestionRow(data as Record<string, unknown>);
        setQuestions((prev) => [...prev, created]);
        setSuccessMsg("Đã thêm câu hỏi mới vào ngân hàng đề.");
        setEditorState(null);
        router.refresh();
      } else if (editorState.questionId) {
        const { data, error } = await supabase
          .from("exam_questions")
          .update({
            topic: draft.topic,
            question_type: draft.question_type,
            cognitive_level: draft.cognitive_level,
            points: draft.points,
            content: draft.content,
            answer_data: draft.answer_data,
            explanation: draft.explanation || null,
          })
          .eq("id", editorState.questionId)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) {
          setErrorMsg("Không cập nhật được câu hỏi: " + error.message);
          return;
        }

        const updated = normalizeQuestionRow(data as Record<string, unknown>);
        setQuestions((prev) =>
          prev.map((q) => (q.id === updated.id ? updated : q))
        );
        setSuccessMsg("Đã cập nhật câu hỏi.");
        setEditorState(null);
      }
    } finally {
      setSavingQuestion(false);
    }
  }

  async function handleDeleteQuestion(item: ExamQuestionRecord) {
    setErrorMsg(null);
    setSuccessMsg(null);
    const ok = window.confirm("Xóa câu hỏi này khỏi ngân hàng đề thi?");
    if (!ok) return;

    const { error } = await supabase
      .from("exam_questions")
      .delete()
      .eq("id", item.id)
      .eq("user_id", userId);

    if (error) {
      setErrorMsg("Không xóa được câu hỏi: " + error.message);
      return;
    }

    setQuestions((prev) => prev.filter((q) => q.id !== item.id));
    setSuccessMsg("Đã xóa câu hỏi.");
    router.refresh();
  }

  async function handleMoveQuestion(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= questions.length) return;
    setErrorMsg(null);

    const nextList = [...questions];
    const current = nextList[index];
    const swap = nextList[targetIdx];
    const currentOrder = current.sort_order || index + 1;
    const swapOrder = swap.sort_order || targetIdx + 1;

    nextList[index] = { ...swap, sort_order: currentOrder };
    nextList[targetIdx] = { ...current, sort_order: swapOrder };
    setQuestions(nextList);

    const [res1, res2] = await Promise.all([
      supabase
        .from("exam_questions")
        .update({ sort_order: swapOrder })
        .eq("id", current.id)
        .eq("user_id", userId),
      supabase
        .from("exam_questions")
        .update({ sort_order: currentOrder })
        .eq("id", swap.id)
        .eq("user_id", userId),
    ]);

    if (res1.error || res2.error) {
      setQuestions(questions);
      setErrorMsg("Không đổi được thứ tự câu hỏi. Vui lòng thử lại.");
    }
  }

  const aiSubjectOptions = useMemo(
    () => getSubjectOptionsForGrade(aiGrade),
    [aiGrade]
  );

  function handleAiGradeChange(nextGrade: string) {
    setAiGrade(nextGrade);
    if (aiSubject) {
      const nextSubjects = getSubjectOptionsForGrade(nextGrade);
      if (!nextSubjects.includes(aiSubject)) {
        setAiSubject("");
      }
    }
  }

  function toggleAiStyleTag(tag: string) {
    setAiStyleTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  }

  async function handleGenerateAi(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!aiSubject.trim()) {
      setErrorMsg(
        "Vui lòng chọn Môn học trong khung Trợ lý AI để sinh câu hỏi đúng chuyên môn."
      );
      return;
    }

    const batchSize =
      aiMode === "missing"
        ? Math.min(MAX_QUESTIONS_PER_CREDIT, stats.missingSlots.length)
        : Math.min(MAX_QUESTIONS_PER_CREDIT, Math.max(1, aiCustomCount));

    setGeneratingAi(true);

    try {
      const res = await fetch("/api/ai/generate-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: exam.id,
          mode: aiMode,
          batchSize,
          grade: aiGrade,
          subject: aiSubject,
          textbook: aiTextbook,
          styleTags: aiStyleTags,
          topic: aiCustomTopic,
          questionType: aiCustomType,
          cognitiveLevel: aiCustomLevel,
          points: exam.matrix.pointsPerQuestion[aiCustomType] || 0.25,
          extraPrompt: aiExtraPrompt,
        }),
      });
      const payload = (await res.json()) as {
        questions?: ExamQuestionRecord[];
        remainingCredits?: number | null;
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(payload.error ?? "Không sinh được câu hỏi bằng AI.");
        return;
      }

      const added = payload.questions ?? [];
      setQuestions((prev) => [...prev, ...added]);
      if (typeof payload.remainingCredits === "number") {
        setAiCredits(payload.remainingCredits);
      }
      setSuccessMsg(
        `AI đã sinh và lưu thành công ${added.length} câu hỏi chuẩn cấu trúc. Thầy cô hãy rà soát lại kiến thức và đáp án nhé!`
      );
      setShowAiPanel(false);
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Lỗi kết nối khi gọi Trợ lý AI."
      );
    } finally {
      setGeneratingAi(false);
    }
  }

  async function handleVariantQuestion(
    item: ExamQuestionRecord,
    mode: "replace" | "duplicate"
  ) {
    setErrorMsg(null);
    setSuccessMsg(null);
    setVariantBusyId(item.id);

    try {
      const res = await fetch("/api/ai/variant-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: item.id, mode }),
      });
      const payload = (await res.json()) as {
        question?: ExamQuestionRecord;
        remainingCredits?: number | null;
        error?: string;
      };

      if (!res.ok || !payload.question) {
        setErrorMsg(payload.error ?? "Không tạo được câu tương tự.");
        return;
      }

      const fresh = payload.question;
      if (mode === "replace") {
        setQuestions((prev) =>
          prev.map((q) => (q.id === fresh.id ? fresh : q))
        );
        setSuccessMsg("Đã đổi số / ngữ cảnh mới cho câu hỏi.");
      } else {
        setQuestions((prev) => [...prev, fresh]);
        setSuccessMsg("Đã tạo thêm 1 câu hỏi tương tự mới vào danh sách.");
      }

      if (typeof payload.remainingCredits === "number") {
        setAiCredits(payload.remainingCredits);
      }
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Lỗi kết nối khi gọi Trợ lý AI."
      );
    } finally {
      setVariantBusyId(null);
    }
  }

  const hasEnoughCredits = isAdmin || aiCredits > 0;

  return (
    <div className="min-w-0 space-y-5">
      {/* Header hành động */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-4 p-5 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
              {exam.matrix.standard === "tt27"
                ? "Thông tư 27 · Tiểu học"
                : "Công văn 7991 · THCS / THPT"}
            </span>
            {exam.linkedClassName && (
              <span className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                <Users aria-hidden="true" className="h-3 w-3 text-teal-400" />
                Lớp {exam.linkedClassName}
              </span>
            )}
            <span className="text-xs text-zinc-500">
              {[exam.subject, exam.grade, `${exam.durationMinutes} phút`]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          <h1 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            {exam.title}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Ngân hàng câu hỏi chuẩn 4 dạng thức · Hỗ trợ công thức Toán KaTeX &amp;
            Trợ lý AI đổi số / sinh theo Ma trận.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/exams" className="desk-button text-xs">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Danh sách đề
          </Link>
          <Link
            href={`/exams/matrix?examId=${exam.id}`}
            className="desk-button text-xs"
          >
            <FileSpreadsheet aria-hidden="true" className="h-4 w-4" />
            Mở Ma trận
          </Link>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="desk-button text-xs"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Thêm câu hỏi
          </button>
          <button
            type="button"
            onClick={() => {
              setAiMode(stats.missingSlots.length > 0 ? "missing" : "custom");
              setShowAiPanel((prev) => !prev);
            }}
            className="desk-button desk-button-primary text-xs"
          >
            <Sparkles aria-hidden="true" className="h-4 w-4 text-teal-300" />
            AI sinh câu theo Ma trận
          </button>
          <button
            type="button"
            disabled={questions.length === 0}
            onClick={() => setShowExportModal(true)}
            title={
              questions.length === 0
                ? "Hãy thêm ít nhất 1 câu hỏi để trộn & xuất file Word đề thi"
                : "Trộn nhiều mã đề và tải file Word Đề thi + Bảng đáp án (0đ AI)"
            }
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download aria-hidden="true" className="h-4 w-4" />
            Trộn &amp; Xuất đề Word
          </button>
          {questions.length > 0 && (
            <>
              <Link
                href={`/play/${exam.id}/host`}
                title="Trình chiếu câu hỏi to rõ lên Tivi kèm Vòng quay may mắn & Bảng điểm Tổ"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
              >
                <Tv aria-hidden="true" className="h-4 w-4 text-amber-700" />
                Chiếu Tivi &amp; Vòng quay
              </Link>
              <Link
                href={`/play/${exam.id}/live`}
                title="Mở phòng Game Live quét QR / nhập PIN 6 số cho học sinh chơi trực tiếp trên điện thoại"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-3.5 py-2 text-xs font-bold text-violet-900 transition hover:bg-violet-100"
              >
                <Gamepad2
                  aria-hidden="true"
                  className="h-4 w-4 text-violet-700"
                />
                Game Live QR
              </Link>
              <Link
                href={`/exams/${exam.id}/online`}
                title="Giao đề thi Online về nhà qua link/QR, tự chấm điểm, thống kê Top 5 câu sai nhiều nhất và xuất Excel"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-900 transition hover:bg-sky-100"
              >
                <Globe aria-hidden="true" className="h-4 w-4 text-sky-700" />
                Thi Online
              </Link>
            </>
          )}
        </div>
      </section>

      {/* Thanh tiến độ khớp Ma trận */}
      <section
        aria-label="Tiến độ câu hỏi theo Ma trận"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="bento-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Tiến độ theo Ma trận
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-zinc-900">
            {stats.totalExisting}
            <span className="text-sm font-medium text-zinc-400">
              {" "}
              / {stats.totalTarget} câu
            </span>
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Tổng điểm:{" "}
            <strong className="text-teal-700">
              {formatScoreVi(stats.totalPointsExisting)}
            </strong>{" "}
            / {formatScoreVi(stats.totalPointsTarget)} điểm
          </p>
        </div>

        {activeTypes.map((type) => {
          const item = stats.byType[type];
          const done = item.target > 0 && item.existing >= item.target;
          return (
            <button
              key={type}
              type="button"
              onClick={() =>
                setTypeFilter((prev) => (prev === type ? "ALL" : type))
              }
              className={`bento-card p-4 text-left transition ${
                typeFilter === type
                  ? "border-teal-500 bg-teal-50/40"
                  : "hover:border-zinc-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-500">
                  {QUESTION_TYPE_LABELS[type].partLabel}
                </span>
                {done && (
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-4 w-4 text-teal-600"
                  />
                )}
              </div>
              <p className="mt-1 truncate text-xs font-bold text-zinc-900">
                {QUESTION_TYPE_LABELS[type].short}
              </p>
              <p className="mt-1.5 text-lg font-extrabold text-zinc-900">
                {item.existing}
                <span className="text-xs font-medium text-zinc-400">
                  {" "}
                  / {item.target} câu
                </span>
              </p>
            </button>
          );
        })}
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Panel Trợ lý AI sinh câu hỏi */}
      {showAiPanel && (
        <section className="bento-card border-teal-200 bg-gradient-to-br from-white to-teal-50/40 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-700">
                <Sparkles className="h-3.5 w-3.5" />
                Trợ lý AI soạn câu hỏi chuẩn 4 dạng thức
              </p>
              <h2 className="mt-1 text-base font-bold text-zinc-900">
                Chọn Khối, Môn học &amp; Bộ sách — AI tự sinh đúng chương trình
              </h2>
              <p className="mt-0.5 text-xs text-zinc-600">
                <strong>1 lượt AI</strong> = 1 lần gọi sinh tối đa{" "}
                <strong>{MAX_QUESTIONS_PER_CREDIT} câu</strong> (không trừ nếu
                gặp lỗi). Đang còn:{" "}
                <strong className="text-orange-700">
                  {isAdmin ? "Vô hạn (Admin)" : `${aiCredits} lượt AI`}
                </strong>
                .
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={aiMode === "missing"}
                onClick={() => setAiMode("missing")}
                className="desk-mode text-xs"
              >
                Sinh câu còn thiếu ({stats.missingSlots.length})
              </button>
              <button
                type="button"
                aria-pressed={aiMode === "custom"}
                onClick={() => setAiMode("custom")}
                className="desk-mode text-xs"
              >
                Sinh tùy chỉnh
              </button>
            </div>
          </div>

          <form onSubmit={handleGenerateAi} className="mt-4 space-y-4">
            {/* Ngữ cảnh chính: Khối lớp, Môn học, Bộ sách giáo khoa */}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold text-zinc-700">
                Khối lớp *
                <select
                  value={aiGrade}
                  onChange={(e) => handleAiGradeChange(e.target.value)}
                  className="desk-field mt-1"
                >
                  {GRADE_GROUPS.slice(0, 3).map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.options.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-zinc-700">
                Môn học *
                <select
                  required
                  value={aiSubject}
                  onChange={(e) => setAiSubject(e.target.value)}
                  className="desk-field mt-1"
                >
                  <option value="">-- Chọn môn học --</option>
                  {aiSubject && !aiSubjectOptions.includes(aiSubject) && (
                    <option value={aiSubject}>{aiSubject}</option>
                  )}
                  {aiSubjectOptions.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-zinc-700">
                Bộ sách giáo khoa
                <select
                  value={aiTextbook}
                  onChange={(e) => setAiTextbook(e.target.value)}
                  className="desk-field mt-1"
                >
                  {TEXTBOOK_OPTIONS.map((book) => (
                    <option key={book} value={book}>
                      {book}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {aiMode === "missing" ? (
              <div className="rounded-xl border border-zinc-200/80 bg-white px-4 py-3 text-xs text-zinc-600">
                {stats.missingSlots.length > 0 ? (
                  <>
                    <p className="font-semibold text-zinc-900">
                      Đợt này AI sẽ tự động sinh{" "}
                      <span className="text-teal-700">
                        {Math.min(
                          MAX_QUESTIONS_PER_CREDIT,
                          stats.missingSlots.length
                        )}{" "}
                        câu còn thiếu tiếp theo
                      </span>{" "}
                      (1 lượt AI):
                    </p>
                    <p className="mt-1 leading-5">
                      {stats.missingSlots
                        .slice(0, MAX_QUESTIONS_PER_CREDIT)
                        .map(
                          (slot, idx) =>
                            `${idx + 1}. ${QUESTION_TYPE_LABELS[slot.question_type].short} (${levelLabels[slot.cognitive_level].short} · ${slot.topic})`
                        )
                        .join(" • ")}
                    </p>
                  </>
                ) : (
                  <p className="font-medium text-teal-800">
                    Đề thi đã đủ toàn bộ số câu theo Ma trận! Hãy chuyển sang tab{" "}
                    <strong>“Sinh tùy chỉnh”</strong> bên trên nếu muốn tạo thêm
                    câu hỏi dự phòng.
                  </p>
                )}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs font-semibold text-zinc-700">
                  Chủ đề / Bài học
                  <input
                    type="text"
                    list="ai-topic-suggestions"
                    value={aiCustomTopic}
                    onChange={(e) => setAiCustomTopic(e.target.value)}
                    placeholder="VD: Hằng đẳng thức, Tế bào..."
                    className="desk-field mt-1"
                  />
                  <datalist id="ai-topic-suggestions">
                    {topicOptions.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </label>

                <label className="text-xs font-semibold text-zinc-700">
                  Dạng câu hỏi
                  <select
                    value={aiCustomType}
                    onChange={(e) =>
                      setAiCustomType(e.target.value as QuestionType)
                    }
                    className="desk-field mt-1"
                  >
                    {QUESTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {QUESTION_TYPE_LABELS[t].short}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-semibold text-zinc-700">
                  Mức độ nhận thức
                  <select
                    value={aiCustomLevel}
                    onChange={(e) =>
                      setAiCustomLevel(e.target.value as CognitiveLevel)
                    }
                    className="desk-field mt-1"
                  >
                    {COGNITIVE_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {levelSelectLabels[lvl]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-semibold text-zinc-700">
                  Số lượng câu (tối đa {MAX_QUESTIONS_PER_CREDIT} câu / 1 lượt)
                  <input
                    type="number"
                    min={1}
                    max={MAX_QUESTIONS_PER_CREDIT}
                    value={aiCustomCount}
                    onChange={(e) =>
                      setAiCustomCount(
                        Math.min(
                          MAX_QUESTIONS_PER_CREDIT,
                          Math.max(1, Number(e.target.value) || 1)
                        )
                      )
                    }
                    className="desk-field mt-1"
                  />
                </label>
              </div>
            )}

            {/* Chọn nhanh phong cách câu hỏi + ghi chú tùy chọn */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-semibold text-zinc-700">
                  Phong cách câu hỏi:
                </span>
                {AI_STYLE_CHIPS.map((tag) => {
                  const active = aiStyleTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleAiStyleTag(tag)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                        active
                          ? "border-teal-600 bg-teal-600 text-white"
                          : "border-zinc-200 bg-white text-zinc-600 hover:border-teal-300 hover:text-teal-800"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {tag}
                    </button>
                  );
                })}
              </div>

              <details className="text-xs text-zinc-600">
                <summary className="cursor-pointer font-semibold text-zinc-700 hover:text-teal-700">
                  Ghi chú thêm cho AI (không bắt buộc)
                </summary>
                <input
                  type="text"
                  value={aiExtraPrompt}
                  onChange={(e) => setAiExtraPrompt(e.target.value)}
                  placeholder="VD: Chỉ hỏi chương 1 và chương 2, không ra câu vẽ hình phức tạp..."
                  className="desk-field mt-2"
                />
              </details>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {!hasEnoughCredits ? (
                <p className="text-xs font-semibold text-orange-700">
                  Bạn đã hết lượt AI. Có thể tiếp tục thêm câu hỏi thủ công hoàn
                  toàn miễn phí.
                </p>
              ) : (
                <span className="text-xs text-zinc-500">
                  Câu hỏi AI sinh xong sẽ lưu ngay vào đề và có thể sửa từng
                  chữ.
                </span>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAiPanel(false)}
                  className="desk-button min-h-9 text-xs"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={
                    generatingAi ||
                    !hasEnoughCredits ||
                    !aiSubject.trim() ||
                    (aiMode === "missing" && stats.missingSlots.length === 0)
                  }
                  className="desk-button desk-button-primary min-h-9 text-xs"
                >
                  {generatingAi ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      AI đang soạn câu hỏi...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 text-teal-300" />
                      {aiMode === "missing" && stats.missingSlots.length > 0
                        ? `Sinh ${Math.min(MAX_QUESTIONS_PER_CREDIT, stats.missingSlots.length)} câu tiếp theo`
                        : `Sinh ${aiCustomCount} câu ${aiSubject ? aiSubject : ""}`}
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Bộ lọc danh sách câu hỏi */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="relative w-full min-w-0 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            aria-label="Tìm câu hỏi theo nội dung hoặc chủ đề"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm câu hỏi, chủ đề..."
            className="min-h-10 w-full rounded-xl border border-zinc-200 bg-[#f7f8fa] py-2 pr-3 pl-10 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Lọc theo dạng câu hỏi"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as "ALL" | QuestionType)
            }
            className="min-h-9 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 font-semibold text-zinc-700 outline-none focus:border-teal-500"
          >
            <option value="ALL">Tất cả dạng câu ({questions.length})</option>
            {QUESTION_TYPES.map((type) => (
              <option key={type} value={type}>
                {QUESTION_TYPE_LABELS[type].short} ({stats.byType[type].existing})
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo mức độ nhận thức"
            value={levelFilter}
            onChange={(e) =>
              setLevelFilter(e.target.value as "ALL" | CognitiveLevel)
            }
            className="min-h-9 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 font-semibold text-zinc-700 outline-none focus:border-teal-500"
          >
            <option value="ALL">Tất cả mức độ</option>
            {COGNITIVE_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {levelLabels[lvl].full}
              </option>
            ))}
          </select>

          {topicOptions.length > 0 && (
            <select
              aria-label="Lọc theo chủ đề"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="min-h-9 max-w-52 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 font-semibold text-zinc-700 outline-none focus:border-teal-500"
            >
              <option value="ALL">Tất cả chủ đề</option>
              {topicOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </div>
      </section>

      {/* Danh sách câu hỏi */}
      {filteredQuestions.length === 0 ? (
        <section className="bento-card border-dashed px-6 py-14 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <Sparkles className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-base font-bold text-zinc-900">
            {questions.length === 0
              ? "Ngân hàng câu hỏi của đề này đang trống"
              : "Không có câu hỏi nào khớp bộ lọc"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-zinc-500">
            {questions.length === 0
              ? "Thầy cô có thể tự nhập câu hỏi thủ công (0đ AI) hoặc bấm nút AI sinh tự động bám sát Ma trận đã lập."
              : "Hãy xóa từ khóa hoặc đặt lại bộ lọc để xem toàn bộ câu hỏi đã lưu."}
          </p>
          {questions.length === 0 && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="desk-button text-xs"
              >
                <Plus className="h-4 w-4" />
                Tự thêm câu hỏi đầu tiên
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiMode(stats.missingSlots.length > 0 ? "missing" : "custom");
                  setShowAiPanel(true);
                }}
                className="desk-button desk-button-primary text-xs"
              >
                <Sparkles className="h-4 w-4 text-teal-300" />
                Nhờ AI sinh câu theo Ma trận
              </button>
            </div>
          )}
        </section>
      ) : (
        <ol className="space-y-4">
          {filteredQuestions.map((item) => {
            const globalIndex = questions.findIndex((q) => q.id === item.id);
            const isVariantBusy = variantBusyId === item.id;
            const questionImage = extractQuestionImage(item.answer_data);

            return (
              <li key={item.id} className="bento-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-bold text-white">
                      Câu {globalIndex + 1}
                    </span>
                    <span className="rounded-md bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                      {QUESTION_TYPE_LABELS[item.question_type].short}
                    </span>
                    <span className="rounded-md bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
                      {levelLabels[item.cognitive_level].full}
                    </span>
                    <span className="rounded-md bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-700">
                      {formatScoreVi(item.points)} điểm
                    </span>
                    {item.topic && (
                      <span className="text-xs font-medium text-zinc-500">
                        · {item.topic}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isVariantBusy || !hasEnoughCredits}
                      onClick={() => handleVariantQuestion(item, "replace")}
                      title="Dùng AI đổi số liệu / ngữ cảnh mới thay cho câu này (tốn 1 lượt AI)"
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-100 disabled:opacity-50"
                    >
                      {isVariantBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      Đổi số
                    </button>

                    <button
                      type="button"
                      disabled={isVariantBusy || !hasEnoughCredits}
                      onClick={() => handleVariantQuestion(item, "duplicate")}
                      title="Dùng AI tạo thêm 1 câu tương tự mới, giữ lại câu gốc (tốn 1 lượt AI)"
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 disabled:opacity-50"
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                      Tạo câu tương tự
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Sửa
                    </button>

                    <button
                      type="button"
                      disabled={globalIndex <= 0}
                      onClick={() => handleMoveQuestion(globalIndex, -1)}
                      aria-label="Đưa câu hỏi lên trên"
                      title="Đưa lên"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={globalIndex >= questions.length - 1}
                      onClick={() => handleMoveQuestion(globalIndex, 1)}
                      aria-label="Đưa câu hỏi xuống dưới"
                      title="Đưa xuống"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuestion(item)}
                      aria-label="Xóa câu hỏi"
                      title="Xóa câu hỏi"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Nội dung câu hỏi */}
                <div className="mt-3.5 text-sm leading-6 text-zinc-900">
                  <MathText text={item.content} />
                </div>

                {/* Hình ảnh minh họa (nếu giáo viên đính kèm) */}
                {questionImage.imageUrl && (
                  <figure className="mt-3 inline-block max-w-full rounded-xl border border-zinc-200/90 bg-white p-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={questionImage.imageUrl}
                      alt={
                        questionImage.imageCaption ||
                        `Hình minh họa Câu ${globalIndex + 1}`
                      }
                      className="max-h-64 w-auto max-w-full rounded-lg object-contain"
                    />
                    {questionImage.imageCaption && (
                      <figcaption className="mt-1.5 text-center text-xs italic text-zinc-500">
                        {questionImage.imageCaption}
                      </figcaption>
                    )}
                  </figure>
                )}

                {/* Hiển thị đáp án theo 4 dạng */}
                {item.question_type === "multiple_choice" && (() => {
                  const data = normalizeAnswerData(
                    "multiple_choice",
                    item.answer_data
                  ) as MultipleChoiceAnswerData;
                  return (
                    <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
                      {OPTION_LETTERS.map((letter, idx) => {
                        const isCorrect = data.correctIndex === idx;
                        return (
                          <div
                            key={letter}
                            className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${
                              isCorrect
                                ? "border-teal-400 bg-teal-50/70 font-semibold text-teal-950"
                                : "border-zinc-200/80 bg-[#f7f8fa]/70 text-zinc-700"
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                                isCorrect
                                  ? "bg-teal-600 text-white"
                                  : "bg-white text-zinc-600 ring-1 ring-zinc-200"
                              }`}
                            >
                              {letter}
                            </span>
                            <MathText text={data.options[idx]} />
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {item.question_type === "true_false_4" && (() => {
                  const data = normalizeAnswerData(
                    "true_false_4",
                    item.answer_data
                  ) as TrueFalse4AnswerData;
                  return (
                    <ul className="mt-3.5 space-y-2">
                      {STATEMENT_LETTERS.map((letter, idx) => {
                        const st = data.statements[idx];
                        return (
                          <li
                            key={letter}
                            className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200/80 bg-[#f7f8fa]/70 px-3 py-2 text-sm text-zinc-800"
                          >
                            <div className="flex items-start gap-2">
                              <span className="font-bold text-zinc-600">
                                {letter})
                              </span>
                              <MathText text={st.text} />
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                st.isTrue
                                  ? "bg-teal-100 text-teal-800"
                                  : "bg-orange-100 text-orange-800"
                              }`}
                            >
                              {st.isTrue ? "Đúng" : "Sai"}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()}

                {item.question_type === "short_answer" && (() => {
                  const data = normalizeAnswerData(
                    "short_answer",
                    item.answer_data
                  ) as ShortAnswerData;
                  return (
                    <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-xl border border-teal-200/80 bg-teal-50/40 px-3.5 py-2.5 text-sm">
                      <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
                        Đáp án:
                      </span>
                      <span className="font-bold text-zinc-900">
                        <MathText text={data.answer} />
                      </span>
                      {data.acceptVariants.length > 0 && (
                        <span className="text-xs text-zinc-500">
                          (Chấp nhận thêm: {data.acceptVariants.join(", ")})
                        </span>
                      )}
                    </div>
                  );
                })()}

                {item.question_type === "essay" && (() => {
                  const data = normalizeAnswerData(
                    "essay",
                    item.answer_data
                  ) as EssayAnswerData;
                  return (
                    <div className="mt-3.5 rounded-xl border border-zinc-200 bg-[#f7f8fa] px-3.5 py-2.5 text-xs leading-6 text-zinc-700">
                      <p className="font-bold text-zinc-800">
                        Hướng dẫn chấm / Biểu điểm:
                      </p>
                      <MathText
                        text={data.rubric || "Chưa nhập hướng dẫn chấm."}
                      />
                    </div>
                  );
                })()}

                {item.explanation && (
                  <details className="mt-3 rounded-xl border border-zinc-100 bg-zinc-50/70 px-3.5 py-2 text-xs text-zinc-600">
                    <summary className="cursor-pointer font-semibold text-zinc-700">
                      Lời giải / Giải thích
                    </summary>
                    <div className="mt-2 leading-6 text-zinc-700">
                      <MathText text={item.explanation} />
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {editorState && (
        <QuestionEditorModal
          mode={editorState.mode}
          standard={exam.matrix.standard}
          topicOptions={topicOptions}
          defaultPointsByType={exam.matrix.pointsPerQuestion}
          initialDraft={editorState.draft}
          saving={savingQuestion}
          onCancel={() => setEditorState(null)}
          onSubmit={handleSaveQuestion}
        />
      )}

      {showExportModal && (
        <ExamExportModal
          examId={exam.id}
          examTitle={exam.title}
          totalQuestions={questions.length}
          targetQuestions={stats.totalTarget}
          isPro={isPro}
          maxExamVariants={maxExamVariants}
          onClose={() => setShowExportModal(false)}
        />
      )}
    </div>
  );
}

