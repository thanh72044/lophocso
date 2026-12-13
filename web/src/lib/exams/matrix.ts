import { normalizeDocumentProfile, type DocumentProfile } from "./documentProfile";

export type StandardType = "cv7991" | "tt27";

export type QuestionType =
  | "multiple_choice"
  | "true_false_4"
  | "short_answer"
  | "essay";

export type CognitiveLevel = "nhan_biet" | "thong_hieu" | "van_dung";

export type DetailedQuestionType = "true_false_4" | "essay";
export type TrueFalseScoring = "unconfirmed" | "per_statement" | "progressive";
export type AssessmentPeriod = "" | "midterm_1" | "endterm_1" | "midterm_2" | "endterm_2" | "other";

export const ASSESSMENT_PERIOD_LABELS: Record<AssessmentPeriod, string> = {
  "": "Chưa chọn",
  midterm_1: "Giữa học kỳ I",
  endterm_1: "Cuối học kỳ I",
  midterm_2: "Giữa học kỳ II",
  endterm_2: "Cuối năm học",
  other: "Khác / Ôn tập",
};

export const TRUE_FALSE_SCORING_LABELS: Record<TrueFalseScoring, string> = {
  unconfirmed: "Chưa chọn cách chấm Đúng/Sai",
  per_statement: "Cộng điểm từng nhận định được đánh giá đúng theo đáp án",
  progressive: "Lũy tiến theo số nhận định được đánh giá đúng (0 / 10 / 25 / 50 / 100%)",
};

export const QUESTION_TYPES: readonly QuestionType[] = [
  "multiple_choice",
  "true_false_4",
  "short_answer",
  "essay",
] as const;

export const COGNITIVE_LEVELS: readonly CognitiveLevel[] = [
  "nhan_biet",
  "thong_hieu",
  "van_dung",
] as const;

export const QUESTION_TYPE_LABELS: Record<
  QuestionType,
  { short: string; full: string; partLabel: string }
> = {
  multiple_choice: {
    short: "Trắc nghiệm (A/B/C/D)",
    full: "Nhiều lựa chọn (A/B/C/D)",
    partLabel: "Phần I.1",
  },
  true_false_4: {
    short: "Đúng / Sai (4 nhận định)",
    full: "Trắc nghiệm Đúng / Sai (4 nhận định a, b, c, d)",
    partLabel: "Phần I.2",
  },
  short_answer: {
    short: "Trả lời ngắn",
    full: "Trả lời ngắn / Điền khuyết",
    partLabel: "Phần I.3",
  },
  essay: {
    short: "Tự luận",
    full: "Tự luận",
    partLabel: "Phần II",
  },
};

export function getCognitiveLabels(
  standard: StandardType
): Record<CognitiveLevel, { short: string; full: string }> {
  if (standard === "tt27") {
    return {
      nhan_biet: { short: "Mức 1", full: "Mức 1" },
      thong_hieu: { short: "Mức 2", full: "Mức 2" },
      van_dung: { short: "Mức 3", full: "Mức 3" },
    };
  }
  return {
    nhan_biet: { short: "Biết", full: "Biết" },
    thong_hieu: { short: "Hiểu", full: "Hiểu" },
    van_dung: { short: "Vận dụng", full: "Vận dụng" },
  };
}

/** Nhãn diễn giải khi nhập liệu; nhãn ngắn trong bảng vẫn giữ Biết–Hiểu–Vận dụng / Mức 1–2–3. */
export function getCognitiveSelectLabels(standard: StandardType): Record<CognitiveLevel, string> {
  return standard === "tt27"
    ? {
        nhan_biet: "Mức 1 — Nhận biết",
        thong_hieu: "Mức 2 — Kết nối",
        van_dung: "Mức 3 — Vận dụng",
      }
    : {
        nhan_biet: "Biết (Nhận biết)",
        thong_hieu: "Hiểu (Thông hiểu)",
        van_dung: "Vận dụng",
      };
}

/** Chỉ là từ ngữ hiển thị, không thay đổi parts/level hoặc cách tính điểm trong JSON. */
export function getQuestionPartLabel(type: DetailedQuestionType): string {
  return type === "true_false_4" ? "Nhận định" : "Phần trả lời";
}

export function getQuestionItemLabel(type: QuestionType): string {
  if (type === "true_false_4") return "nhận định";
  if (type === "essay") return "câu/phần trả lời";
  return "câu";
}

export const OBJECTIVE_QUESTION_TYPES: readonly QuestionType[] = [
  "multiple_choice",
  "true_false_4",
  "short_answer",
] as const;

export function getObjectiveQuestionTypes(activeTypes: readonly QuestionType[]): QuestionType[] {
  return activeTypes.filter((type) => OBJECTIVE_QUESTION_TYPES.includes(type));
}

/** Nhãn ngắn cho tiêu đề bảng theo Phụ lục 1 & 2 CV 7991 / TT 27. */
export function getMatrixColumnLabel(type: QuestionType, standard: StandardType): string {
  if (type === "multiple_choice") return "Nhiều lựa chọn";
  if (type === "true_false_4") return standard === "tt27" ? "Đúng – Sai" : "“Đúng – Sai”";
  if (type === "short_answer") return standard === "tt27" ? "Điền khuyết / TL ngắn" : "Trả lời ngắn";
  return "Tự luận";
}

/** Tổng hợp số câu/lệnh hỏi, điểm và tỉ lệ % theo từng mức độ cho một dòng chủ đề/nội dung. */
export function getTopicLevelSummary(
  row: MatrixTopicRow,
  config: ExamMatrixConfig,
  totalExamPoints: number
): {
  levels: Record<CognitiveLevel, { count: number; points: number }>;
  totalQuestions: number;
  totalItems: number;
  totalPoints: number;
  percent: number;
} {
  const levels: Record<CognitiveLevel, { count: number; points: number }> = {
    nhan_biet: { count: 0, points: 0 },
    thong_hieu: { count: 0, points: 0 },
    van_dung: { count: 0, points: 0 },
  };
  let totalQuestions = 0;
  let totalItems = 0;
  let totalPoints = 0;
  for (const type of getActiveQuestionTypes(config)) {
    const stats = getTopicTypeLevelStats(row, type, config);
    totalQuestions += stats.count;
    totalPoints += stats.points;
    for (const level of COGNITIVE_LEVELS) {
      levels[level].count += stats.levels[level].count;
      levels[level].points = round2(levels[level].points + stats.levels[level].points);
      totalItems += stats.levels[level].count;
    }
  }
  totalPoints = round2(totalPoints);
  const percent = totalExamPoints > 0 ? round2((totalPoints / totalExamPoints) * 100) : 0;
  return { levels, totalQuestions, totalItems, totalPoints, percent };
}

export type LevelCounts = Record<CognitiveLevel, number>;

export function getCognitiveDescriptions(standard: StandardType): Record<CognitiveLevel, string> {
  return standard === "tt27"
    ? {
        nhan_biet: "Nhận biết, nhắc lại, mô tả nội dung đã học; áp dụng trực tiếp trong tình huống quen thuộc.",
        thong_hieu: "Kết nối, sắp xếp nội dung đã học để giải quyết vấn đề có nội dung tương tự.",
        van_dung: "Vận dụng nội dung đã học để giải quyết vấn đề mới hoặc đưa ra phản hồi hợp lý trong học tập, cuộc sống.",
      }
    : {
        nhan_biet: "Nhận biết, nêu hoặc mô tả kiến thức theo yêu cầu cần đạt.",
        thong_hieu: "Giải thích, so sánh, phân tích hoặc kết nối kiến thức theo yêu cầu cần đạt.",
        van_dung: "Sử dụng kiến thức, kỹ năng để giải quyết nhiệm vụ hoặc tình huống theo yêu cầu cần đạt.",
      };
}

export interface MatrixQuestionPart {
  id: string;
  label: string;
  level: CognitiveLevel;
  points: number;
}

export interface MatrixQuestionPlan {
  id: string;
  level: CognitiveLevel;
  points: number;
  parts: MatrixQuestionPart[];
}

export interface MatrixTopicRow {
  id: string;
  topic: string;
  requirement: string; // Giữ mô tả của dữ liệu cũ; không tự gán cho mọi mức độ.
  content: string;
  requirements: Record<CognitiveLevel, string>;
  counts: Record<QuestionType, LevelCounts>;
  questionPlans?: Partial<Record<DetailedQuestionType, MatrixQuestionPlan[]>>;
  competencyCodes?: string;
}

export interface ExamMatrixConfig {
  schemaVersion: 2;
  standard: StandardType;
  enabledTypes?: QuestionType[];
  pointsPerQuestion: Record<QuestionType, number>;
  topics: MatrixTopicRow[];
  assessmentPeriod: AssessmentPeriod;
  guidanceReference: string;
  trueFalseScoring: TrueFalseScoring;
  targetLevelPercents: LevelCounts | null;
  reviewStatus: "draft" | "reviewed";
  starterTemplate?: { id: string; name: string; contentReviewed: boolean };
  documentProfile?: DocumentProfile;
  linkedClass?: { id?: string; name: string };
}

export function getActiveQuestionTypes(config: ExamMatrixConfig): QuestionType[] {
  if (!config.enabledTypes) {
    return [...QUESTION_TYPES];
  }
  const activeSet = new Set(config.enabledTypes);
  const ordered = QUESTION_TYPES.filter((qType) => activeSet.has(qType));
  return ordered;
}

export interface MatrixSummary {
  totalQuestions: number;
  totalItems: number;
  totalPoints: number;
  deltaFromTen: number;
  isExactTen: boolean;
  byType: Record<QuestionType, { count: number; itemCount: number; points: number; percent: number }>;
  byLevel: Record<CognitiveLevel, { count: number; points: number; percent: number }>;
  topicTotals: Record<string, { count: number; points: number }>;
  byTypeAndLevel: Record<QuestionType, Record<CognitiveLevel, { count: number; points: number }>>;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatScoreVi(value: number): string {
  return round2(value).toFixed(2).replace(".", ",");
}

export function createEmptyCounts(): Record<QuestionType, LevelCounts> {
  return {
    multiple_choice: { nhan_biet: 0, thong_hieu: 0, van_dung: 0 },
    true_false_4: { nhan_biet: 0, thong_hieu: 0, van_dung: 0 },
    short_answer: { nhan_biet: 0, thong_hieu: 0, van_dung: 0 },
    essay: { nhan_biet: 0, thong_hieu: 0, van_dung: 0 },
  };
}

export function createTopicRow(
  id: string,
  topic = "",
  requirement = ""
): MatrixTopicRow {
  return {
    id,
    topic,
    requirement,
    content: "",
    requirements: { nhan_biet: "", thong_hieu: "", van_dung: "" },
    counts: createEmptyCounts(),
  };
}

/**
 * Mẫu tham khảo của sản phẩm, không phải cấu trúc bắt buộc cho mọi môn/lớp.
 */
export function createPresetMatrix(standard: StandardType): ExamMatrixConfig {
  if (standard === "tt27") {
    // Tiểu học (TT27): 6 ABCD (0.5đ = 3đ) + 4 Điền khuyết (0.5đ = 2đ) + 5 Tự luận (1.0đ = 5đ) = 10,00đ
    return normalizeLoadedMatrix({
      standard: "tt27",
      enabledTypes: ["multiple_choice", "short_answer", "essay"],
      pointsPerQuestion: {
        multiple_choice: 0.5,
        true_false_4: 1.0,
        short_answer: 0.5,
        essay: 1.0,
      },
      topics: [
        {
          id: "topic-1",
          topic: "Chủ đề 1: Kiến thức trọng tâm phần A",
          requirement:
            "Nhận biết khái niệm cơ bản, thực hiện phép tính hoặc đọc hiểu thông tin đơn giản.",
          counts: {
            multiple_choice: { nhan_biet: 2, thong_hieu: 1, van_dung: 0 },
            true_false_4: { nhan_biet: 0, thong_hieu: 0, van_dung: 0 },
            short_answer: { nhan_biet: 1, thong_hieu: 1, van_dung: 0 },
            essay: { nhan_biet: 1, thong_hieu: 1, van_dung: 0 },
          },
        },
        {
          id: "topic-2",
          topic: "Chủ đề 2: Vận dụng & Giải quyết vấn đề phần B",
          requirement:
            "Kết nối kiến thức giải bài toán có lời văn hoặc viết đoạn văn ngắn theo tình huống.",
          counts: {
            multiple_choice: { nhan_biet: 1, thong_hieu: 2, van_dung: 0 },
            true_false_4: { nhan_biet: 0, thong_hieu: 0, van_dung: 0 },
            short_answer: { nhan_biet: 0, thong_hieu: 1, van_dung: 1 },
            essay: { nhan_biet: 0, thong_hieu: 1, van_dung: 2 },
          },
        },
      ],
    });
  }

  // Mẫu tham khảo THCS/THPT, không dùng làm khẳng định về quy định bắt buộc.
  // 12 ABCD (0.25 = 3.0đ) + 2 Đ/S 4 ý (1.0 = 2.0đ) + 4 TL ngắn (0.5 = 2.0đ) + 3 Tự luận (1.0 = 3.0đ) = 10,00đ
  // Phân bổ mức độ: NB 4.0đ (40%), TH 3.0đ (30%), VD 3.0đ (30%)
  return normalizeLoadedMatrix({
    standard: "cv7991",
    enabledTypes: ["multiple_choice", "true_false_4", "short_answer", "essay"],
    pointsPerQuestion: {
      multiple_choice: 0.25,
      true_false_4: 1.0,
      short_answer: 0.5,
      essay: 1.0,
    },
    topics: [
      {
        id: "topic-1",
        topic: "Chủ đề 1: Kiến thức nền tảng & Quy tắc cơ bản",
        requirement:
          "Nêu được định nghĩa, tính chất; nhận dạng công thức và áp dụng trực tiếp vào bài toán quen thuộc.",
        counts: {
          multiple_choice: { nhan_biet: 4, thong_hieu: 2, van_dung: 0 },
          true_false_4: { nhan_biet: 1, thong_hieu: 0, van_dung: 0 },
          short_answer: { nhan_biet: 1, thong_hieu: 1, van_dung: 0 },
          essay: { nhan_biet: 1, thong_hieu: 0, van_dung: 0 },
        },
      },
      {
        id: "topic-2",
        topic: "Chủ đề 2: Biến đổi & Phân tích trung bình",
        requirement:
          "Giải thích được mối liên hệ, rút gọn biểu thức hoặc xét tính đúng/sai của các mệnh đề.",
        counts: {
          multiple_choice: { nhan_biet: 2, thong_hieu: 2, van_dung: 0 },
          true_false_4: { nhan_biet: 0, thong_hieu: 1, van_dung: 0 },
          short_answer: { nhan_biet: 0, thong_hieu: 1, van_dung: 0 },
          essay: { nhan_biet: 0, thong_hieu: 0, van_dung: 1 },
        },
      },
      {
        id: "topic-3",
        topic: "Chủ đề 3: Tổng hợp & Vận dụng thực tiễn",
        requirement:
          "Vận dụng linh hoạt kiến thức giải quyết bài toán tổng hợp hoặc tình huống thực tế.",
        counts: {
          multiple_choice: { nhan_biet: 0, thong_hieu: 0, van_dung: 2 },
          true_false_4: { nhan_biet: 0, thong_hieu: 0, van_dung: 0 },
          short_answer: { nhan_biet: 0, thong_hieu: 0, van_dung: 1 },
          essay: { nhan_biet: 0, thong_hieu: 0, van_dung: 1 },
        },
      },
    ],
    targetLevelPercents: { nhan_biet: 40, thong_hieu: 30, van_dung: 30 },
  });
}

export function createQuestionPlan(
  id: string,
  type: DetailedQuestionType,
  level: CognitiveLevel,
  points: number
): MatrixQuestionPlan {
  const cents = Math.round(points * 100);
  return {
    id, level, points,
    parts: type === "true_false_4"
      ? ["a", "b", "c", "d"].map((label, index) => ({
          id: `${id}-${label}`, label, level,
          points: (Math.floor(cents / 4) + (index < cents % 4 ? 1 : 0)) / 100,
        }))
      : [],
  };
}

export function getQuestionPlans(
  row: MatrixTopicRow,
  type: DetailedQuestionType,
  config: ExamMatrixConfig
): MatrixQuestionPlan[] {
  const plans = row.questionPlans?.[type];
  if (plans) return plans;
  return COGNITIVE_LEVELS.flatMap((level) =>
    Array.from({ length: row.counts[type][level] }, (_, index) =>
      createQuestionPlan(`${row.id}-${type}-${level}-${index + 1}`, type, level, config.pointsPerQuestion[type])
    )
  );
}

export function setQuestionPlans(
  row: MatrixTopicRow,
  type: DetailedQuestionType,
  plans: MatrixQuestionPlan[]
): MatrixTopicRow {
  const counts: LevelCounts = { nhan_biet: 0, thong_hieu: 0, van_dung: 0 };
  for (const plan of plans) counts[plan.level]++;
  return {
    ...row,
    counts: { ...row.counts, [type]: counts },
    questionPlans: { ...row.questionPlans, [type]: plans },
  };
}

/** Đếm câu độc lập; các ô mức độ đếm lệnh hỏi/ý khi câu có nhiều ý. */
export function getTopicTypeLevelStats(row: MatrixTopicRow, type: QuestionType, config: ExamMatrixConfig) {
  const levels: Record<CognitiveLevel, { count: number; points: number }> = {
    nhan_biet: { count: 0, points: 0 },
    thong_hieu: { count: 0, points: 0 },
    van_dung: { count: 0, points: 0 },
  };
  let count = 0;
  let points = 0;
  if (type === "true_false_4" || type === "essay") {
    for (const plan of getQuestionPlans(row, type, config)) {
      count++;
      points += plan.points;
      if (plan.parts.length === 0) {
        levels[plan.level].count++;
        levels[plan.level].points += plan.points;
      } else {
        for (const part of plan.parts) {
          levels[part.level].count++;
          // Lũy tiến không có điểm độc lập từng ý. Chia đều chỉ là quy ước phân bổ ma trận.
          levels[part.level].points += type === "true_false_4" && config.trueFalseScoring !== "per_statement"
            ? plan.points / plan.parts.length
            : part.points;
        }
      }
    }
  } else {
    for (const level of COGNITIVE_LEVELS) {
      const n = row.counts[type][level];
      const p = n * config.pointsPerQuestion[type];
      levels[level] = { count: n, points: p };
      count += n;
      points += p;
    }
  }
  return { count, points, levels };
}

export function calculateMatrixSummary(config: ExamMatrixConfig): MatrixSummary {
  const byType = Object.fromEntries(QUESTION_TYPES.map((type) => [type, { count: 0, itemCount: 0, points: 0, percent: 0 }])) as MatrixSummary["byType"];
  const byLevel = Object.fromEntries(COGNITIVE_LEVELS.map((level) => [level, { count: 0, points: 0, percent: 0 }])) as MatrixSummary["byLevel"];
  const byTypeAndLevel = Object.fromEntries(QUESTION_TYPES.map((type) => [type,
    Object.fromEntries(COGNITIVE_LEVELS.map((level) => [level, { count: 0, points: 0 }]))
  ])) as MatrixSummary["byTypeAndLevel"];
  const topicTotals: MatrixSummary["topicTotals"] = {};
  let totalQuestions = 0;
  let totalItems = 0;
  let totalPoints = 0;

  for (const row of config.topics) {
    let topicCount = 0;
    let topicPoints = 0;
    for (const type of getActiveQuestionTypes(config)) {
      const stats = getTopicTypeLevelStats(row, type, config);
      topicCount += stats.count;
      topicPoints += stats.points;
      byType[type].count += stats.count;
      byType[type].points += stats.points;
      for (const level of COGNITIVE_LEVELS) {
        const cell = stats.levels[level];
        totalItems += cell.count;
        byType[type].itemCount += cell.count;
        byLevel[level].count += cell.count;
        byLevel[level].points += cell.points;
        byTypeAndLevel[type][level].count += cell.count;
        byTypeAndLevel[type][level].points += cell.points;
      }
    }
    totalQuestions += topicCount;
    totalPoints += topicPoints;
    topicTotals[row.id] = { count: topicCount, points: round2(topicPoints) };
  }
  totalPoints = round2(totalPoints);
  for (const item of [...Object.values(byType), ...Object.values(byLevel)]) {
    item.percent = totalPoints > 0 ? round2(item.points / totalPoints * 100) : 0;
    item.points = round2(item.points);
  }
  return {
    totalQuestions, totalItems, totalPoints,
    deltaFromTen: round2(totalPoints - 10),
    isExactTen: Math.round(totalPoints * 100) === 1000,
    byType, byLevel, byTypeAndLevel, topicTotals,
  };
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown): string { return typeof value === "string" ? value : ""; }
function nonnegative(value: unknown, fallback = 0): number {
  if (value === undefined || value === null) return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}
function cognitiveLevel(value: unknown): CognitiveLevel {
  return COGNITIVE_LEVELS.includes(value as CognitiveLevel) ? value as CognitiveLevel : "nhan_biet";
}

/** Đọc cả JSON cũ lẫn mới; không thay điểm 0 bằng điểm mẫu hoặc tự điền yêu cầu cần đạt. */
export function normalizeLoadedMatrix(raw: unknown, fallbackStandard: StandardType = "cv7991"): ExamMatrixConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return createPresetMatrix(fallbackStandard);
  const obj = record(raw);
  const standard = obj.standard === "tt27" || obj.standard === "cv7991" ? obj.standard : fallbackStandard;
  const rawPoints = record(obj.pointsPerQuestion);
  const defaults = { multiple_choice: standard === "tt27" ? 0.5 : 0.25, true_false_4: 1, short_answer: 0.5, essay: 1 };
  const pointsPerQuestion = Object.fromEntries(QUESTION_TYPES.map((type) => [type, nonnegative(rawPoints[type], defaults[type])])) as Record<QuestionType, number>;
  const topics = (Array.isArray(obj.topics) ? obj.topics : []).map((value, index) => {
    const item = record(value);
    let row = createTopicRow(text(item.id) || `topic-${index + 1}`, text(item.topic), text(item.requirement));
    row.content = text(item.content);
    if (typeof item.competencyCodes === "string") row.competencyCodes = item.competencyCodes;
    const requirements = record(item.requirements);
    const counts = record(item.counts);
    for (const level of COGNITIVE_LEVELS) row.requirements[level] = text(requirements[level]);
    for (const type of QUESTION_TYPES) {
      for (const level of COGNITIVE_LEVELS) row.counts[type][level] = Math.floor(nonnegative(record(counts[type])[level]));
    }
    const rawPlans = record(item.questionPlans);
    for (const type of ["true_false_4", "essay"] as const) {
      if (!Array.isArray(rawPlans[type])) continue;
      const plans = rawPlans[type].map((value, planIndex) => {
        const plan = record(value);
        const id = text(plan.id) || `${row.id}-${type}-${planIndex + 1}`;
        return {
          id, level: cognitiveLevel(plan.level), points: nonnegative(plan.points),
          parts: (Array.isArray(plan.parts) ? plan.parts : []).map((value, partIndex) => {
            const part = record(value);
            return { id: text(part.id) || `${id}-${partIndex + 1}`, label: text(part.label), level: cognitiveLevel(part.level), points: nonnegative(part.points) };
          }),
        };
      });
      row = setQuestionPlans(row, type, plans);
    }
    return row;
  });
  const defaultTypes = standard === "tt27" ? ["multiple_choice", "short_answer", "essay"] : [...QUESTION_TYPES];
  const rawEnabledTypes = obj.enabledTypes;
  const enabledTypes = Array.isArray(rawEnabledTypes)
    ? QUESTION_TYPES.filter((type) => rawEnabledTypes.includes(type))
    : QUESTION_TYPES.filter((type) => defaultTypes.includes(type) || topics.some((row) => COGNITIVE_LEVELS.some((level) => row.counts[type][level] > 0)));
  const targets = record(obj.targetLevelPercents);
  const config: ExamMatrixConfig = {
    schemaVersion: 2, standard, enabledTypes, pointsPerQuestion, topics,
    assessmentPeriod: Object.hasOwn(ASSESSMENT_PERIOD_LABELS, text(obj.assessmentPeriod)) ? text(obj.assessmentPeriod) as AssessmentPeriod : "",
    guidanceReference: text(obj.guidanceReference),
    trueFalseScoring: obj.trueFalseScoring === "per_statement" || obj.trueFalseScoring === "progressive" ? obj.trueFalseScoring : "unconfirmed",
    targetLevelPercents: obj.targetLevelPercents && typeof obj.targetLevelPercents === "object"
      ? { nhan_biet: nonnegative(targets.nhan_biet), thong_hieu: nonnegative(targets.thong_hieu), van_dung: nonnegative(targets.van_dung) } : null,
    reviewStatus: "draft", // Luôn yêu cầu rà soát lại sau khi tải/migrate dữ liệu.
  };
  const starter = record(obj.starterTemplate);
  if (obj.documentProfile) config.documentProfile = normalizeDocumentProfile(obj.documentProfile, standard);
  if (text(starter.id)) config.starterTemplate = { id: text(starter.id), name: text(starter.name), contentReviewed: false };
  const rawLinkedClass = record(obj.linkedClass);
  const linkedClassName = text(rawLinkedClass.name).trim();
  if (linkedClassName) {
    const linkedClassId = text(rawLinkedClass.id).trim();
    config.linkedClass = linkedClassId
      ? { id: linkedClassId, name: linkedClassName }
      : { name: linkedClassName };
  }
  config.topics = topics.map((row) => {
    for (const type of ["true_false_4", "essay"] as const) row = setQuestionPlans(row, type, getQuestionPlans(row, type, config));
    return row;
  });
  return config;
}

