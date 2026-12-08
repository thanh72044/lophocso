import type { CognitiveLevel, DetailedQuestionType, QuestionType } from "./matrix";

// ID theo vị trí hiển thị, không dùng mã dữ liệu có thể trùng/hỏng trong bản nháp cũ.
// Chỉ dùng cho giao diện; không lưu các ID này vào matrix_json.
export const matrixFields = {
  title: "exam-title",
  subject: "exam-subject",
  grade: "exam-grade",
  duration: "exam-duration",
  questionTypes: "matrix-question-types",
  table: "matrix-table",
  addTopic: "matrix-add-topic",
  period: "matrix-assessment-period",
  guidance: "matrix-guidance-reference",
  trueFalseScoring: "matrix-true-false-scoring",
  targets: "matrix-target-percents",
  templateReview: "matrix-template-review",
  targetPercent: (level: CognitiveLevel) => `matrix-target-${level}`,
  unitPoints: (type: QuestionType) => `matrix-unit-points-${type}`,
  topicName: (row: number) => `matrix-row-${row}-topic`,
  content: (row: number) => `matrix-row-${row}-content`,
  requirement: (row: number, level: CognitiveLevel) => `matrix-row-${row}-requirement-${level}`,
  count: (row: number, type: QuestionType, level: CognitiveLevel) => `matrix-row-${row}-${type}-${level}-count`,
  question: (row: number, type: DetailedQuestionType, question: number) => `matrix-row-${row}-${type}-${question}`,
  questionPoints: (row: number, type: DetailedQuestionType, question: number) => `matrix-row-${row}-${type}-${question}-points`,
  questionLevel: (row: number, type: DetailedQuestionType, question: number) => `matrix-row-${row}-${type}-${question}-level`,
  partLevel: (row: number, type: DetailedQuestionType, question: number, part: number) => `matrix-row-${row}-${type}-${question}-part-${part}-level`,
  partLabel: (row: number, type: DetailedQuestionType, question: number, part: number) => `matrix-row-${row}-${type}-${question}-part-${part}-label`,
  partPoints: (row: number, type: DetailedQuestionType, question: number, part: number) => `matrix-row-${row}-${type}-${question}-part-${part}-points`,
  partsTotal: (row: number, type: DetailedQuestionType, question: number) => `matrix-row-${row}-${type}-${question}-parts-total`,
};

/** Gọi sau khi React đã hiển thị đúng tab. Mở mọi details cha trước khi cuộn/focus. */
export function focusMatrixField(fieldId: string, root: Pick<Document, "getElementById"> = document): boolean {
  const field = root.getElementById(fieldId);
  if (!field) return false;
  let parent = field.parentElement;
  while (parent) {
    if (parent.tagName === "DETAILS") parent.setAttribute("open", "");
    parent = parent.parentElement;
  }
  const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  field.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center", inline: "center" });
  field.focus({ preventScroll: true });
  return true;
}