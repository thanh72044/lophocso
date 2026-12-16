import { QUESTION_TYPES, type QuestionType } from "./matrix";
import {
  OPTION_LETTERS,
  STATEMENT_LETTERS,
  extractQuestionImage,
  normalizeAnswerData,
  withQuestionImage,
  type EssayAnswerData,
  type ExamQuestionRecord,
  type MultipleChoiceAnswerData,
  type ShortAnswerData,
  type TrueFalse4AnswerData,
} from "./questions";

export interface ExamShuffleOptions {
  /** Số lượng mã đề cần tạo (1..12) */
  variantCount: number;
  /** Số mã đề bắt đầu (VD: 101 -> 101, 102, 103...) */
  startCode?: number;
  /** Đảo thứ tự câu hỏi trong từng phần */
  shuffleQuestions?: boolean;
  /** Đảo thứ tự 4 phương án A, B, C, D của câu trắc nghiệm */
  shuffleMcOptions?: boolean;
  /** Đảo thứ tự 4 nhận định a, b, c, d của câu Đúng/Sai */
  shuffleTfStatements?: boolean;
  /** Giữ nguyên thứ tự gốc cho mã đề đầu tiên */
  keepFirstCodeOriginal?: boolean;
  /** Hạt giống ngẫu nhiên để tạo kết quả ổn định khi kiểm thử */
  seed?: number;
}

export interface ShuffledQuestionItem {
  /** Số thứ tự hiển thị trong phần (1, 2, 3...) */
  displayNumber: number;
  /** Thứ tự câu trong danh sách gốc của đề */
  originalNumber: number;
  question: ExamQuestionRecord;
  /** Chuỗi đáp án tóm tắt cho Bảng đáp án tổng hợp */
  answerSummary: string;
}

export interface ShuffledExamSection {
  questionType: QuestionType;
  /** Số thứ tự phần (1, 2, 3, 4) đánh nối tiếp theo các phần thực có */
  partIndex: number;
  items: ShuffledQuestionItem[];
}

export interface ShuffledExamVariant {
  code: string;
  sections: ShuffledExamSection[];
  totalQuestions: number;
  totalPoints: number;
}

/** Bộ sinh số ngẫu nhiên tuyến tính gọn nhẹ (Mulberry32) giúp kết quả trộn đều và tái lập được. */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStringToSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Tạo dãy mã đề chuẩn (VD: startCode = 101, count = 4 -> ["101", "102", "103", "104"]).
 * Nếu startCode < 100 thì đệm số 0 tối thiểu 2 chữ số (VD: 1 -> "01", "02").
 */
export function buildExamVariantCodes(
  variantCount: number,
  startCode = 101
): string[] {
  const safeCount = Math.max(1, Math.min(12, Math.floor(variantCount) || 1));
  const safeStart =
    Number.isInteger(startCode) && startCode >= 1 && startCode <= 9900
      ? startCode
      : 101;
  const padWidth = safeStart < 10 ? 2 : String(safeStart).length;
  return Array.from({ length: safeCount }, (_, idx) =>
    String(safeStart + idx).padStart(padWidth, "0")
  );
}

function shuffleSingleQuestion(
  question: ExamQuestionRecord,
  rng: () => number,
  opts: {
    shuffleMcOptions: boolean;
    shuffleTfStatements: boolean;
  }
): { question: ExamQuestionRecord; answerSummary: string } {
  const image = extractQuestionImage(question.answer_data);

  if (question.question_type === "multiple_choice") {
    const mc = normalizeAnswerData(
      "multiple_choice",
      question.answer_data
    ) as MultipleChoiceAnswerData;

    const indexed = mc.options.map((text, idx) => ({
      text,
      isCorrect: idx === mc.correctIndex,
    }));
    const ordered = opts.shuffleMcOptions
      ? shuffleWithRng(indexed, rng)
      : indexed;
    const nextCorrectIdx = Math.max(
      0,
      ordered.findIndex((item) => item.isCorrect)
    );
    const nextOptions: [string, string, string, string] = [
      ordered[0].text,
      ordered[1].text,
      ordered[2].text,
      ordered[3].text,
    ];
    const nextAnswerData = withQuestionImage(
      { options: nextOptions, correctIndex: nextCorrectIdx },
      image
    );

    return {
      question: { ...question, answer_data: nextAnswerData },
      answerSummary: OPTION_LETTERS[nextCorrectIdx] ?? "A",
    };
  }

  if (question.question_type === "true_false_4") {
    const tf = normalizeAnswerData(
      "true_false_4",
      question.answer_data
    ) as TrueFalse4AnswerData;
    const ordered = opts.shuffleTfStatements
      ? shuffleWithRng(tf.statements, rng)
      : [...tf.statements];
    const nextStatements: TrueFalse4AnswerData["statements"] = [
      ordered[0],
      ordered[1],
      ordered[2],
      ordered[3],
    ];
    const nextAnswerData = withQuestionImage(
      { statements: nextStatements },
      image
    );
    const summary = nextStatements
      .map(
        (st, idx) => `${STATEMENT_LETTERS[idx]}-${st.isTrue ? "Đ" : "S"}`
      )
      .join(", ");

    return {
      question: { ...question, answer_data: nextAnswerData },
      answerSummary: summary,
    };
  }

  if (question.question_type === "short_answer") {
    const sa = normalizeAnswerData(
      "short_answer",
      question.answer_data
    ) as ShortAnswerData;
    const variantsNote =
      sa.acceptVariants.length > 0
        ? ` (hoặc ${sa.acceptVariants.join("; ")})`
        : "";
    return {
      question: { ...question, answer_data: sa },
      answerSummary: `${sa.answer}${variantsNote}`,
    };
  }

  const essay = normalizeAnswerData(
    "essay",
    question.answer_data
  ) as EssayAnswerData;
  return {
    question: { ...question, answer_data: essay },
    answerSummary: essay.rubric || "Xem hướng dẫn chấm",
  };
}

function getVariantSignature(sections: readonly ShuffledExamSection[]): string {
  return sections
    .map((sec) =>
      sec.items
        .map((it) => `${it.question.id}:${it.answerSummary}`)
        .join(",")
    )
    .join("|");
}

/**
 * Trộn ngân hàng câu hỏi thành 1..12 mã đề chuẩn, giữ nguyên trật tự các phần
 * (Nhiều lựa chọn -> Đúng/Sai -> Trả lời ngắn -> Tự luận) và tự đồng bộ bảng đáp án.
 */
export function generateExamVariants(
  questions: readonly ExamQuestionRecord[],
  options: ExamShuffleOptions
): ShuffledExamVariant[] {
  const codes = buildExamVariantCodes(options.variantCount, options.startCode);
  const shuffleQuestions = options.shuffleQuestions ?? true;
  const shuffleMcOptions = options.shuffleMcOptions ?? true;
  const shuffleTfStatements = options.shuffleTfStatements ?? true;
  const keepFirstCodeOriginal =
    options.keepFirstCodeOriginal ?? codes.length === 1;

  // Giữ thứ tự sort_order gốc và gắn originalNumber để đối chiếu
  const indexedQuestions = [...questions]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((question, idx) => ({ question, originalNumber: idx + 1 }));

  const groupedByType = QUESTION_TYPES.map((type) => ({
    type,
    entries: indexedQuestions.filter((entry) => entry.question.question_type === type),
  })).filter((group) => group.entries.length > 0);

  const baseSeed =
    typeof options.seed === "number" && Number.isFinite(options.seed)
      ? Math.floor(options.seed)
      : hashStringToSeed(
          indexedQuestions.map((e) => e.question.id).join("|") +
            `:${codes.join(",")}`
        );

  const usedSignatures = new Set<string>();
  const variants: ShuffledExamVariant[] = [];

  for (let variantIdx = 0; variantIdx < codes.length; variantIdx++) {
    const code = codes[variantIdx];
    const isOriginalPass = variantIdx === 0 && keepFirstCodeOriginal;

    let chosenSections: ShuffledExamSection[] = [];
    // Thử tối đa 6 lần để tránh hai mã đề tình cờ trùng y hệt nhau khi số câu ít
    for (let attempt = 0; attempt < 6; attempt++) {
      const rng = createSeededRandom(
        baseSeed + variantIdx * 7919 + attempt * 104729
      );

      const sections: ShuffledExamSection[] = groupedByType.map(
        (group, partIdx) => {
          const orderedEntries =
            !isOriginalPass && shuffleQuestions && group.entries.length > 1
              ? shuffleWithRng(group.entries, rng)
              : [...group.entries];

          const items: ShuffledQuestionItem[] = orderedEntries.map(
            (entry, idx) => {
              const { question, answerSummary } = shuffleSingleQuestion(
                entry.question,
                rng,
                {
                  shuffleMcOptions: !isOriginalPass && shuffleMcOptions,
                  shuffleTfStatements: !isOriginalPass && shuffleTfStatements,
                }
              );
              return {
                displayNumber: idx + 1,
                originalNumber: entry.originalNumber,
                question,
                answerSummary,
              };
            }
          );

          return {
            questionType: group.type,
            partIndex: partIdx + 1,
            items,
          };
        }
      );

      chosenSections = sections;
      const sig = getVariantSignature(sections);
      if (isOriginalPass || !usedSignatures.has(sig)) {
        usedSignatures.add(sig);
        break;
      }
    }

    const totalQuestions = chosenSections.reduce(
      (sum, sec) => sum + sec.items.length,
      0
    );
    const totalPoints = Number(
      chosenSections
        .reduce(
          (sum, sec) =>
            sum +
            sec.items.reduce(
              (acc, it) => acc + (Number(it.question.points) || 0),
              0
            ),
          0
        )
        .toFixed(2)
    );

    variants.push({
      code,
      sections: chosenSections,
      totalQuestions,
      totalPoints,
    });
  }

  return variants;
}

