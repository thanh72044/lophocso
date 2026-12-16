import {
  COGNITIVE_LEVELS,
  QUESTION_TYPES,
  getActiveQuestionTypes,
  getQuestionPlans,
  round2,
  type CognitiveLevel,
  type ExamMatrixConfig,
  type QuestionType,
} from "./matrix";

export interface QuestionImageAttachment {
  imageUrl?: string;
  imageCaption?: string;
}

export interface MultipleChoiceAnswerData extends QuestionImageAttachment {
  options: [string, string, string, string];
  correctIndex: number;
}

export interface TrueFalseStatement {
  text: string;
  isTrue: boolean;
}

export interface TrueFalse4AnswerData extends QuestionImageAttachment {
  statements: [
    TrueFalseStatement,
    TrueFalseStatement,
    TrueFalseStatement,
    TrueFalseStatement,
  ];
}

export interface ShortAnswerData extends QuestionImageAttachment {
  answer: string;
  acceptVariants: string[];
}

export interface EssayAnswerData extends QuestionImageAttachment {
  rubric: string;
}

export type QuestionAnswerData =
  | MultipleChoiceAnswerData
  | TrueFalse4AnswerData
  | ShortAnswerData
  | EssayAnswerData;

export interface ExamQuestionRecord {
  id: string;
  exam_id: string;
  user_id: string;
  topic: string | null;
  question_type: QuestionType;
  cognitive_level: CognitiveLevel;
  points: number;
  content: string;
  answer_data: QuestionAnswerData;
  explanation: string | null;
  sort_order: number;
  created_at?: string;
}

export interface QuestionDraftInput {
  topic: string;
  question_type: QuestionType;
  cognitive_level: CognitiveLevel;
  points: number;
  content: string;
  answer_data: QuestionAnswerData;
  explanation: string;
}

export interface MatrixQuestionSlot {
  topic: string;
  contentFocus: string;
  requirement: string;
  question_type: QuestionType;
  cognitive_level: CognitiveLevel;
  points: number;
}

export interface QuestionBankStats {
  totalExisting: number;
  totalTarget: number;
  totalPointsExisting: number;
  totalPointsTarget: number;
  byType: Record<QuestionType, { existing: number; target: number }>;
  missingSlots: MatrixQuestionSlot[];
}

export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;
export const STATEMENT_LETTERS = ["a", "b", "c", "d"] as const;

export function createDefaultAnswerData(type: QuestionType): QuestionAnswerData {
  switch (type) {
    case "multiple_choice":
      return { options: ["", "", "", ""], correctIndex: 0 };
    case "true_false_4":
      return {
        statements: [
          { text: "", isTrue: true },
          { text: "", isTrue: false },
          { text: "", isTrue: true },
          { text: "", isTrue: false },
        ],
      };
    case "short_answer":
      return { answer: "", acceptVariants: [] };
    case "essay":
      return { rubric: "" };
  }
}

export function normalizeCognitiveLevel(value: unknown): CognitiveLevel {
  if (
    value === "nhan_biet" ||
    value === "thong_hieu" ||
    value === "van_dung"
  ) {
    return value;
  }
  if (value === "van_dung_cao") return "van_dung";
  return "nhan_biet";
}

export function normalizeQuestionType(value: unknown): QuestionType {
  if (
    value === "multiple_choice" ||
    value === "true_false_4" ||
    value === "short_answer" ||
    value === "essay"
  ) {
    return value;
  }
  return "multiple_choice";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export const MAX_QUESTION_IMAGE_DATA_URL_LENGTH = 600_000;
export const MAX_QUESTION_IMAGE_CAPTION_LENGTH = 200;

const SAFE_DATA_IMAGE_REGEX =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

/** Kiểm tra và làm sạch URL/DataURL hình ảnh đính kèm câu hỏi (chặn SVG/HTML/JS). */
export function sanitizeQuestionImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith("data:")) {
    if (trimmed.length > MAX_QUESTION_IMAGE_DATA_URL_LENGTH) return undefined;
    return SAFE_DATA_IMAGE_REGEX.test(trimmed) ? trimmed : undefined;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export function sanitizeQuestionImageCaption(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim().slice(0, MAX_QUESTION_IMAGE_CAPTION_LENGTH);
  return trimmed || undefined;
}

export function extractQuestionImage(
  answerData: unknown
): QuestionImageAttachment {
  const obj = asRecord(answerData);
  const imageUrl = sanitizeQuestionImageUrl(obj.imageUrl);
  if (!imageUrl) return {};
  const imageCaption = sanitizeQuestionImageCaption(obj.imageCaption);
  return imageCaption ? { imageUrl, imageCaption } : { imageUrl };
}

export function withQuestionImage<T extends QuestionAnswerData>(
  answerData: T,
  image: QuestionImageAttachment
): T {
  const next = { ...answerData } as Record<string, unknown>;
  delete next.imageUrl;
  delete next.imageCaption;

  const cleanUrl = sanitizeQuestionImageUrl(image.imageUrl);
  if (cleanUrl) {
    next.imageUrl = cleanUrl;
    const cleanCaption = sanitizeQuestionImageCaption(image.imageCaption);
    if (cleanCaption) {
      next.imageCaption = cleanCaption;
    }
  }

  return next as T;
}

export function normalizeAnswerData(
  type: QuestionType,
  raw: unknown
): QuestionAnswerData {
  const obj = asRecord(raw);
  const image = extractQuestionImage(obj);

  if (type === "multiple_choice") {
    const rawOpts = Array.isArray(obj.options) ? obj.options : [];
    const options: [string, string, string, string] = [
      typeof rawOpts[0] === "string" ? rawOpts[0].trim() : "",
      typeof rawOpts[1] === "string" ? rawOpts[1].trim() : "",
      typeof rawOpts[2] === "string" ? rawOpts[2].trim() : "",
      typeof rawOpts[3] === "string" ? rawOpts[3].trim() : "",
    ];
    const rawIdx = Number(obj.correctIndex);
    const correctIndex =
      Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 3 ? rawIdx : 0;
    return withQuestionImage({ options, correctIndex }, image);
  }

  if (type === "true_false_4") {
    const rawStmts = Array.isArray(obj.statements) ? obj.statements : [];
    const makeStmt = (idx: number): TrueFalseStatement => {
      const item = asRecord(rawStmts[idx]);
      return {
        text: typeof item.text === "string" ? item.text.trim() : "",
        isTrue: Boolean(item.isTrue),
      };
    };
    return withQuestionImage(
      {
        statements: [makeStmt(0), makeStmt(1), makeStmt(2), makeStmt(3)],
      },
      image
    );
  }

  if (type === "short_answer") {
    const answer = typeof obj.answer === "string" ? obj.answer.trim() : "";
    const rawVariants = Array.isArray(obj.acceptVariants)
      ? obj.acceptVariants
      : [];
    const acceptVariants = rawVariants
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
    return withQuestionImage({ answer, acceptVariants }, image);
  }

  return withQuestionImage(
    {
      rubric: typeof obj.rubric === "string" ? obj.rubric.trim() : "",
    },
    image
  );
}

export function normalizeQuestionRow(raw: Record<string, unknown>): ExamQuestionRecord {
  const type = normalizeQuestionType(raw.question_type);
  const rawPoints = Number(raw.points);
  return {
    id: String(raw.id ?? ""),
    exam_id: String(raw.exam_id ?? ""),
    user_id: String(raw.user_id ?? ""),
    topic: typeof raw.topic === "string" ? raw.topic : null,
    question_type: type,
    cognitive_level: normalizeCognitiveLevel(raw.cognitive_level),
    points:
      Number.isFinite(rawPoints) && rawPoints > 0 ? round2(rawPoints) : 0.25,
    content: typeof raw.content === "string" ? raw.content : "",
    answer_data: normalizeAnswerData(type, raw.answer_data),
    explanation: typeof raw.explanation === "string" ? raw.explanation : null,
    sort_order: Number.isFinite(Number(raw.sort_order))
      ? Number(raw.sort_order)
      : 0,
    created_at:
      typeof raw.created_at === "string" ? raw.created_at : undefined,
  };
}

export function validateQuestionDraft(draft: QuestionDraftInput): string | null {
  if (!draft.content.trim()) {
    return "Vui lòng nhập nội dung câu hỏi.";
  }
  if (!Number.isFinite(draft.points) || draft.points <= 0 || draft.points > 10) {
    return "Điểm câu hỏi phải lớn hơn 0 và không vượt quá 10.";
  }

  if (draft.question_type === "multiple_choice") {
    const data = normalizeAnswerData("multiple_choice", draft.answer_data) as MultipleChoiceAnswerData;
    if (data.options.some((opt) => !opt.trim())) {
      return "Vui lòng nhập đủ cả 4 phương án A, B, C, D.";
    }
    if (data.correctIndex < 0 || data.correctIndex > 3) {
      return "Vui lòng chọn 1 đáp án đúng (A, B, C hoặc D).";
    }
  } else if (draft.question_type === "true_false_4") {
    const data = normalizeAnswerData("true_false_4", draft.answer_data) as TrueFalse4AnswerData;
    if (data.statements.some((st) => !st.text.trim())) {
      return "Câu Đúng / Sai cần nhập đủ cả 4 nhận định a, b, c, d.";
    }
  } else if (draft.question_type === "short_answer") {
    const data = normalizeAnswerData("short_answer", draft.answer_data) as ShortAnswerData;
    if (!data.answer.trim()) {
      return "Vui lòng nhập đáp án chính cho câu Trả lời ngắn.";
    }
  }

  return null;
}

/** Trích xuất danh sách các suất câu hỏi dự kiến từ Ma trận để theo dõi tiến độ & giao AI sinh đúng chuẩn. */
export function buildMatrixQuestionTargets(
  matrix: ExamMatrixConfig
): MatrixQuestionSlot[] {
  const slots: MatrixQuestionSlot[] = [];
  const activeTypes = getActiveQuestionTypes(matrix);

  for (const row of matrix.topics) {
    const topicName = row.topic.trim() || row.content.trim() || "Chủ đề chung";
    const contentFocus = row.content.trim() || topicName;

    for (const type of activeTypes) {
      if (type === "true_false_4" || type === "essay") {
        const plans = getQuestionPlans(row, type, matrix);
        for (const plan of plans) {
          const primaryLevel = plan.parts[0]?.level ?? plan.level;
          const requirement =
            row.requirements[primaryLevel]?.trim() ||
            row.requirement.trim() ||
            "";
          slots.push({
            topic: topicName,
            contentFocus,
            requirement,
            question_type: type,
            cognitive_level: primaryLevel,
            points: round2(plan.points || matrix.pointsPerQuestion[type] || 1),
          });
        }
      } else {
        const unitPts = round2(matrix.pointsPerQuestion[type] || 0.25);
        for (const level of COGNITIVE_LEVELS) {
          const count = Math.max(0, Math.floor(row.counts[type][level] || 0));
          const requirement =
            row.requirements[level]?.trim() || row.requirement.trim() || "";
          for (let i = 0; i < count; i++) {
            slots.push({
              topic: topicName,
              contentFocus,
              requirement,
              question_type: type,
              cognitive_level: level,
              points: unitPts,
            });
          }
        }
      }
    }
  }

  return slots;
}

/** Tính tiến độ câu hỏi hiện có so với Ma trận và liệt kê các suất câu còn thiếu. */
export function calculateQuestionBankStats(
  questions: readonly ExamQuestionRecord[],
  matrix: ExamMatrixConfig
): QuestionBankStats {
  const targets = buildMatrixQuestionTargets(matrix);
  const byType = Object.fromEntries(
    QUESTION_TYPES.map((type) => [type, { existing: 0, target: 0 }])
  ) as Record<QuestionType, { existing: number; target: number }>;

  for (const slot of targets) {
    byType[slot.question_type].target += 1;
  }
  for (const q of questions) {
    byType[q.question_type].existing += 1;
  }

  // Khớp câu hiện có vào các suất của Ma trận (ưu tiên khớp đúng type + level + topic, sau đó khớp type + level, cuối cùng khớp type)
  const pool = [...questions];
  const missingSlots: MatrixQuestionSlot[] = [];

  for (const slot of targets) {
    const slotTopic = slot.topic.trim().toLowerCase();
    let idx = pool.findIndex(
      (q) =>
        q.question_type === slot.question_type &&
        q.cognitive_level === slot.cognitive_level &&
        (q.topic ?? "").trim().toLowerCase() === slotTopic
    );
    if (idx === -1) {
      idx = pool.findIndex(
        (q) =>
          q.question_type === slot.question_type &&
          q.cognitive_level === slot.cognitive_level
      );
    }
    if (idx === -1) {
      idx = pool.findIndex((q) => q.question_type === slot.question_type);
    }
    if (idx !== -1) {
      pool.splice(idx, 1);
    } else {
      missingSlots.push(slot);
    }
  }

  const totalPointsExisting = round2(
    questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0)
  );
  const totalPointsTarget = round2(
    targets.reduce((sum, s) => sum + (Number(s.points) || 0), 0)
  );

  return {
    totalExisting: questions.length,
    totalTarget: targets.length,
    totalPointsExisting,
    totalPointsTarget,
    byType,
    missingSlots,
  };
}

