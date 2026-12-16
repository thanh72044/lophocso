"use client";

import { useRef, useState } from "react";
import {
  COGNITIVE_LEVELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  getCognitiveSelectLabels,
  type CognitiveLevel,
  type QuestionType,
  type StandardType,
} from "@/lib/exams/matrix";
import {
  OPTION_LETTERS,
  STATEMENT_LETTERS,
  createDefaultAnswerData,
  extractQuestionImage,
  normalizeAnswerData,
  validateQuestionDraft,
  withQuestionImage,
  type EssayAnswerData,
  type MultipleChoiceAnswerData,
  type QuestionAnswerData,
  type QuestionDraftInput,
  type ShortAnswerData,
  type TrueFalse4AnswerData,
} from "@/lib/exams/questions";
import {
  extractImageFileFromClipboard,
  processQuestionImageFile,
} from "@/lib/exams/questionImage";
import { MathText } from "./MathText";
import {
  AlertCircle,
  Check,
  ImagePlus,
  Loader2,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";

const MATH_SNIPPETS = [
  { label: "Phân số", snippet: "$\\frac{a}{b}$" },
  { label: "Lũy thừa", snippet: "$x^2$" },
  { label: "Căn bậc hai", snippet: "$\\sqrt{x}$" },
  { label: "Nhân / Chia", snippet: "$a \\cdot b$" },
  { label: "Độ / Góc", snippet: "$90^\\circ$" },
  { label: "Biểu thức dòng riêng", snippet: "$$x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$$" },
] as const;

interface QuestionEditorModalProps {
  mode: "create" | "edit";
  standard: StandardType;
  topicOptions: readonly string[];
  defaultPointsByType: Record<QuestionType, number>;
  initialDraft: QuestionDraftInput;
  saving: boolean;
  onCancel: () => void;
  onSubmit: (draft: QuestionDraftInput) => Promise<void>;
}

export function QuestionEditorModal({
  mode,
  standard,
  topicOptions,
  defaultPointsByType,
  initialDraft,
  saving,
  onCancel,
  onSubmit,
}: QuestionEditorModalProps) {
  const [topic, setTopic] = useState(initialDraft.topic);
  const [questionType, setQuestionType] = useState<QuestionType>(
    initialDraft.question_type
  );
  const [cognitiveLevel, setCognitiveLevel] = useState<CognitiveLevel>(
    initialDraft.cognitive_level
  );
  const [points, setPoints] = useState<number>(initialDraft.points);
  const [content, setContent] = useState(initialDraft.content);
  const [answerData, setAnswerData] = useState<QuestionAnswerData>(() =>
    normalizeAnswerData(initialDraft.question_type, initialDraft.answer_data)
  );
  const [variantsText, setVariantsText] = useState(() => {
    if (initialDraft.question_type !== "short_answer") return "";
    const sa = normalizeAnswerData(
      "short_answer",
      initialDraft.answer_data
    ) as ShortAnswerData;
    return sa.acceptVariants.join("; ");
  });
  const [explanation, setExplanation] = useState(initialDraft.explanation);
  const initialImage = extractQuestionImage(initialDraft.answer_data);
  const [imageUrl, setImageUrl] = useState<string>(initialImage.imageUrl ?? "");
  const [imageCaption, setImageCaption] = useState<string>(
    initialImage.imageCaption ?? ""
  );
  const [processingImage, setProcessingImage] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const levelLabels = getCognitiveSelectLabels(standard);

  async function handleAttachImageFile(file: File | null) {
    if (!file) return;
    setErrorMsg(null);
    setProcessingImage(true);
    try {
      const dataUrl = await processQuestionImageFile(file);
      setImageUrl(dataUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Không thể xử lý hình ảnh này."
      );
    } finally {
      setProcessingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handlePasteImage(e: React.ClipboardEvent) {
    const pastedFile = extractImageFileFromClipboard(e.clipboardData);
    if (!pastedFile) return;
    e.preventDefault();
    void handleAttachImageFile(pastedFile);
  }

  function handleDropImage(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDraggingImage(false);
    const droppedFile = e.dataTransfer.files?.[0] ?? null;
    if (droppedFile) {
      void handleAttachImageFile(droppedFile);
    }
  }

  function handleChangeType(nextType: QuestionType) {
    if (nextType === questionType) return;
    setQuestionType(nextType);
    setAnswerData(createDefaultAnswerData(nextType));
    setVariantsText("");
    if (mode === "create") {
      const defPts = defaultPointsByType[nextType];
      if (Number.isFinite(defPts) && defPts > 0) {
        setPoints(defPts);
      }
    }
    setErrorMsg(null);
  }

  function insertSnippet(snippet: string) {
    setContent((prev) => (prev ? `${prev} ${snippet}` : snippet));
  }

  async function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    let finalAnswerData = answerData;
    if (questionType === "short_answer") {
      const sa = normalizeAnswerData(
        "short_answer",
        answerData
      ) as ShortAnswerData;
      finalAnswerData = {
        answer: sa.answer.trim(),
        acceptVariants: variantsText
          .split(/[;,\n]+/)
          .map((item) => item.trim())
          .filter(Boolean),
      };
    }

    const answerWithImage = withQuestionImage(
      normalizeAnswerData(questionType, finalAnswerData),
      imageUrl ? { imageUrl, imageCaption } : {}
    );

    const draft: QuestionDraftInput = {
      topic: topic.trim() || topicOptions[0] || "Chủ đề chung",
      question_type: questionType,
      cognitive_level: cognitiveLevel,
      points,
      content: content.trim(),
      answer_data: answerWithImage,
      explanation: explanation.trim(),
    };

    const validationError = validateQuestionDraft(draft);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    await onSubmit(draft);
  }

  const mcData =
    questionType === "multiple_choice"
      ? (normalizeAnswerData(
          "multiple_choice",
          answerData
        ) as MultipleChoiceAnswerData)
      : null;
  const tfData =
    questionType === "true_false_4"
      ? (normalizeAnswerData(
          "true_false_4",
          answerData
        ) as TrueFalse4AnswerData)
      : null;
  const saData =
    questionType === "short_answer"
      ? (normalizeAnswerData("short_answer", answerData) as ShortAnswerData)
      : null;
  const essayData =
    questionType === "essay"
      ? (normalizeAnswerData("essay", answerData) as EssayAnswerData)
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-editor-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-zinc-950/50 p-4 backdrop-blur-[1px]"
    >
      <div className="my-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
              Ngân hàng câu hỏi
            </p>
            <h2
              id="question-editor-title"
              className="text-lg font-bold text-zinc-900"
            >
              {mode === "create" ? "Thêm câu hỏi mới" : "Chỉnh sửa câu hỏi"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleFormSubmit}
          onPaste={handlePasteImage}
          className="max-h-[80vh] space-y-4 overflow-y-auto px-6 py-5"
        >
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-xs font-medium text-orange-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Thông tin phân loại */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-zinc-700">
              Dạng câu hỏi
              <select
                value={questionType}
                onChange={(e) =>
                  handleChangeType(e.target.value as QuestionType)
                }
                className="desk-field mt-1"
              >
                {QUESTION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {QUESTION_TYPE_LABELS[type].short}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-zinc-700">
              Mức độ nhận thức
              <select
                value={cognitiveLevel}
                onChange={(e) =>
                  setCognitiveLevel(e.target.value as CognitiveLevel)
                }
                className="desk-field mt-1"
              >
                {COGNITIVE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {levelLabels[lvl]}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-zinc-700">
              Chủ đề / Bài học
              <input
                type="text"
                list="matrix-topic-suggestions"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Chọn hoặc gõ tên chủ đề"
                className="desk-field mt-1"
              />
              <datalist id="matrix-topic-suggestions">
                {topicOptions.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>

            <label className="text-xs font-semibold text-zinc-700">
              Điểm câu hỏi
              <input
                type="number"
                step="0.05"
                min="0.05"
                max="10"
                required
                value={points}
                onChange={(e) => setPoints(Number(e.target.value))}
                className="desk-field mt-1"
              />
            </label>
          </div>

          {/* Nội dung câu hỏi + chèn nhanh công thức KaTeX */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="question-content-input"
                className="text-xs font-semibold text-zinc-700"
              >
                Nội dung câu hỏi * (hỗ trợ công thức Toán <code>$...$</code>)
              </label>
              <div className="flex flex-wrap gap-1">
                {MATH_SNIPPETS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => insertSnippet(item.snippet)}
                    className="rounded-lg border border-zinc-200 bg-[#f7f8fa] px-2 py-0.5 text-[11px] font-medium text-zinc-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              id="question-content-input"
              rows={3}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="VD: Giải phương trình $2x^2 - 5x + 2 = 0$..."
              className="desk-field resize-y"
            />
            {content.includes("$") && (
              <div className="mt-2 rounded-xl border border-teal-200/70 bg-teal-50/40 px-3.5 py-2.5 text-sm text-zinc-900">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-teal-700">
                  Xem trước công thức
                </p>
                <MathText text={content} />
              </div>
            )}
          </div>

          {/* Hình ảnh minh họa (tùy chọn — chọn từ máy, kéo thả hoặc dán Ctrl+V) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-700">
                Hình ảnh minh họa (tùy chọn)
              </span>
              <span className="text-[11px] text-zinc-500">
                Chọn ảnh PNG/JPG/WebP hoặc bấm <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-700">Ctrl + V</kbd> để dán ảnh chụp màn hình
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) =>
                void handleAttachImageFile(e.target.files?.[0] ?? null)
              }
              className="hidden"
            />

            {imageUrl ? (
              <div className="rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 p-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="flex max-h-52 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-white p-2 sm:w-56 sm:shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl}
                      alt={imageCaption || "Hình minh họa câu hỏi"}
                      className="max-h-48 w-auto max-w-full rounded object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <label className="block text-xs font-semibold text-zinc-700">
                      Chú thích hình ảnh (không bắt buộc)
                      <input
                        type="text"
                        maxLength={200}
                        value={imageCaption}
                        onChange={(e) => setImageCaption(e.target.value)}
                        placeholder="VD: Hình 1: Tam giác ABC vuông tại A"
                        className="desk-field mt-1"
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={processingImage}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1 text-xs font-semibold text-zinc-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 disabled:opacity-50"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Đổi ảnh khác
                      </button>
                      <button
                        type="button"
                        disabled={processingImage}
                        onClick={() => {
                          setImageUrl("");
                          setImageCaption("");
                        }}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Xóa ảnh
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingImage(true);
                }}
                onDragLeave={() => setIsDraggingImage(false)}
                onDrop={handleDropImage}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 transition ${
                  isDraggingImage
                    ? "border-teal-500 bg-teal-50/70"
                    : "border-zinc-300 bg-[#f7f8fa]/60 hover:border-teal-400"
                }`}
              >
                <div className="flex items-center gap-2.5 text-xs text-zinc-600">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 ring-1 ring-zinc-200">
                    {processingImage ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImagePlus className="h-4 w-4" />
                    )}
                  </span>
                  <div>
                    <p className="font-semibold text-zinc-800">
                      {processingImage
                        ? "Đang nén và tối ưu hình ảnh..."
                        : "Chưa có hình minh họa cho câu hỏi này"}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Kéo thả ảnh vào đây, chọn từ máy hoặc chụp màn hình rồi nhấn Ctrl + V.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={processingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Chọn ảnh từ máy
                </button>
              </div>
            )}
          </div>

          {/* Nhập đáp án theo từng dạng câu hỏi */}
          {mcData && (
            <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 p-4">
              <p className="text-xs font-bold text-zinc-800">
                4 phương án lựa chọn (bấm chọn đáp án đúng)
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {OPTION_LETTERS.map((letter, idx) => {
                  const isCorrect = mcData.correctIndex === idx;
                  return (
                    <div
                      key={letter}
                      className={`rounded-xl border p-2.5 transition ${
                        isCorrect
                          ? "border-teal-500 bg-teal-50/60"
                          : "border-zinc-200 bg-white"
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-zinc-800">
                          <input
                            type="radio"
                            name="mc-correct"
                            checked={isCorrect}
                            onChange={() =>
                              setAnswerData({ ...mcData, correctIndex: idx })
                            }
                            className="h-3.5 w-3.5 text-teal-600 focus:ring-teal-500"
                          />
                          <span>Phương án {letter}</span>
                        </label>
                        {isCorrect && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            <Check className="h-3 w-3" /> Đáp án đúng
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        value={mcData.options[idx]}
                        onChange={(e) => {
                          const nextOpts: [string, string, string, string] = [
                            ...mcData.options,
                          ];
                          nextOpts[idx] = e.target.value;
                          setAnswerData({ ...mcData, options: nextOpts });
                        }}
                        placeholder={`Nhập nội dung phương án ${letter}...`}
                        className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 outline-none focus:border-teal-500"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tfData && (
            <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 p-4">
              <p className="text-xs font-bold text-zinc-800">
                4 nhận định Đúng / Sai (a, b, c, d)
              </p>
              <div className="space-y-2">
                {STATEMENT_LETTERS.map((letter, idx) => {
                  const stmt = tfData.statements[idx];
                  return (
                    <div
                      key={letter}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-2.5 sm:flex-nowrap"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-xs font-bold text-zinc-700">
                        {letter})
                      </span>
                      <input
                        type="text"
                        required
                        value={stmt.text}
                        onChange={(e) => {
                          const next = tfData.statements.map((item, i) =>
                            i === idx ? { ...item, text: e.target.value } : item
                          ) as TrueFalse4AnswerData["statements"];
                          setAnswerData({ statements: next });
                        }}
                        placeholder={`Nhập nhận định ${letter}...`}
                        className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-sm text-zinc-900 outline-none focus:border-teal-500"
                      />
                      <div className="flex shrink-0 overflow-hidden rounded-lg border border-zinc-200 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => {
                            const next = tfData.statements.map((item, i) =>
                              i === idx ? { ...item, isTrue: true } : item
                            ) as TrueFalse4AnswerData["statements"];
                            setAnswerData({ statements: next });
                          }}
                          className={`px-2.5 py-1.5 transition ${
                            stmt.isTrue
                              ? "bg-teal-600 text-white"
                              : "bg-white text-zinc-500 hover:bg-zinc-50"
                          }`}
                        >
                          Đúng
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = tfData.statements.map((item, i) =>
                              i === idx ? { ...item, isTrue: false } : item
                            ) as TrueFalse4AnswerData["statements"];
                            setAnswerData({ statements: next });
                          }}
                          className={`px-2.5 py-1.5 transition ${
                            !stmt.isTrue
                              ? "bg-orange-600 text-white"
                              : "bg-white text-zinc-500 hover:bg-zinc-50"
                          }`}
                        >
                          Sai
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {saData && (
            <div className="grid gap-3 rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 p-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-zinc-700">
                Đáp án chính xác *
                <input
                  type="text"
                  required
                  value={saData.answer}
                  onChange={(e) =>
                    setAnswerData({ ...saData, answer: e.target.value })
                  }
                  placeholder="VD: 42 hoặc 2,5"
                  className="desk-field mt-1"
                />
              </label>
              <label className="text-xs font-semibold text-zinc-700">
                Cách ghi chấp nhận thêm (cách nhau bằng dấu ;)
                <input
                  type="text"
                  value={variantsText}
                  onChange={(e) => setVariantsText(e.target.value)}
                  placeholder="VD: 2.5; 5/2"
                  className="desk-field mt-1"
                />
              </label>
            </div>
          )}

          {essayData && (
            <div className="rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 p-4">
              <label className="block text-xs font-semibold text-zinc-700">
                Hướng dẫn chấm / Biểu điểm chi tiết
                <textarea
                  rows={4}
                  value={essayData.rubric}
                  onChange={(e) => setAnswerData({ rubric: e.target.value })}
                  placeholder="VD: - Bước 1 lập phương trình đúng (0,5 điểm)&#10;- Bước 2 giải và kết luận đúng (0,5 điểm)"
                  className="desk-field mt-1 resize-y"
                />
              </label>
            </div>
          )}

          {/* Lời giải / ghi chú giáo viên */}
          <label className="block text-xs font-semibold text-zinc-700">
            Lời giải / Giải thích nhanh (tùy chọn)
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Ghi ngắn gọn hướng giải để đối chiếu đáp án khi chấm hoặc chiếu chữa bài..."
              className="desk-field mt-1 resize-y"
            />
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
            <button
              type="button"
              onClick={onCancel}
              className="desk-button text-xs"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || processingImage}
              className="desk-button desk-button-primary text-xs"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {mode === "create" ? "Lưu câu hỏi mới" : "Cập nhật câu hỏi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

