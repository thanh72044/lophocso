export type StandardType = "cv7991" | "tt27";

export type QuestionType =
  | "multiple_choice"
  | "true_false_4"
  | "short_answer"
  | "essay";

export type CognitiveLevel = "nhan_biet" | "thong_hieu" | "van_dung";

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
    short: "Đúng / Sai (4 ý)",
    full: "Đúng / Sai (4 ý a,b,c,d)",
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
      nhan_biet: { short: "Mức 1 (Biết)", full: "Mức 1 (Nhận biết)" },
      thong_hieu: { short: "Mức 2 (Hiểu)", full: "Mức 2 (Kết nối / Thông hiểu)" },
      van_dung: { short: "Mức 3 (Vận dụng)", full: "Mức 3 (Vận dụng)" },
    };
  }
  return {
    nhan_biet: { short: "Nhận biết", full: "Nhận biết" },
    thong_hieu: { short: "Thông hiểu", full: "Thông hiểu" },
    van_dung: { short: "Vận dụng", full: "Vận dụng" },
  };
}

export type LevelCounts = Record<CognitiveLevel, number>;

export interface MatrixTopicRow {
  id: string;
  topic: string;
  requirement: string; // Yêu cầu cần đạt (dùng cho Bản Đặc tả)
  counts: Record<QuestionType, LevelCounts>;
}

export interface ExamMatrixConfig {
  standard: StandardType;
  enabledTypes?: QuestionType[];
  pointsPerQuestion: Record<QuestionType, number>;
  topics: MatrixTopicRow[];
}

export function getActiveQuestionTypes(config: ExamMatrixConfig): QuestionType[] {
  if (!config.enabledTypes || config.enabledTypes.length === 0) {
    return [...QUESTION_TYPES];
  }
  const activeSet = new Set(config.enabledTypes);
  const ordered = QUESTION_TYPES.filter((qType) => activeSet.has(qType));
  return ordered.length > 0 ? ordered : [...QUESTION_TYPES];
}

export interface MatrixSummary {
  totalQuestions: number;
  totalPoints: number;
  deltaFromTen: number;
  isExactTen: boolean;
  byType: Record<QuestionType, { count: number; points: number; percent: number }>;
  byLevel: Record<CognitiveLevel, { count: number; points: number; percent: number }>;
  topicTotals: Record<string, { count: number; points: number }>;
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
    counts: createEmptyCounts(),
  };
}

/**
 * Tạo bộ Ma trận mẫu tròn đúng 10,00 điểm theo chuẩn CV 7991 hoặc Thông tư 27.
 */
export function createPresetMatrix(standard: StandardType): ExamMatrixConfig {
  if (standard === "tt27") {
    // Tiểu học (TT27): 6 ABCD (0.5đ = 3đ) + 4 Điền khuyết (0.5đ = 2đ) + 5 Tự luận (1.0đ = 5đ) = 10,00đ
    return {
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
    };
  }

  // CV 7991 (THCS/THPT):
  // 12 ABCD (0.25 = 3.0đ) + 2 Đ/S 4 ý (1.0 = 2.0đ) + 4 TL ngắn (0.5 = 2.0đ) + 3 Tự luận (1.0 = 3.0đ) = 10,00đ
  // Phân bổ mức độ: NB 4.0đ (40%), TH 3.0đ (30%), VD 3.0đ (30%)
  return {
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
          essay: { nhan_biet: 0, thong_hieu: 1, van_dung: 0 },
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
  };
}

export function calculateMatrixSummary(
  config: ExamMatrixConfig
): MatrixSummary {
  const byType: MatrixSummary["byType"] = {
    multiple_choice: { count: 0, points: 0, percent: 0 },
    true_false_4: { count: 0, points: 0, percent: 0 },
    short_answer: { count: 0, points: 0, percent: 0 },
    essay: { count: 0, points: 0, percent: 0 },
  };

  const byLevel: MatrixSummary["byLevel"] = {
    nhan_biet: { count: 0, points: 0, percent: 0 },
    thong_hieu: { count: 0, points: 0, percent: 0 },
    van_dung: { count: 0, points: 0, percent: 0 },
  };

  const topicTotals: Record<string, { count: number; points: number }> = {};

  let totalQuestions = 0;
  let totalPoints = 0;

  const activeTypes = getActiveQuestionTypes(config);

  for (const row of config.topics) {
    let topicCount = 0;
    let topicPoints = 0;

    for (const qType of activeTypes) {
      const unitPoint = Number(config.pointsPerQuestion[qType]) || 0;
      for (const level of COGNITIVE_LEVELS) {
        const count = Math.max(0, Math.floor(row.counts[qType][level] || 0));
        if (count === 0) continue;

        const pts = count * unitPoint;
        totalQuestions += count;
        totalPoints += pts;

        topicCount += count;
        topicPoints += pts;

        byType[qType].count += count;
        byType[qType].points += pts;

        byLevel[level].count += count;
        byLevel[level].points += pts;
      }
    }

    topicTotals[row.id] = {
      count: topicCount,
      points: round2(topicPoints),
    };
  }

  totalPoints = round2(totalPoints);
  const deltaFromTen = round2(totalPoints - 10);
  const isExactTen = Math.round(totalPoints * 100) === 1000;

  for (const qType of QUESTION_TYPES) {
    byType[qType].points = round2(byType[qType].points);
    byType[qType].percent =
      totalPoints > 0 ? Math.round((byType[qType].points / totalPoints) * 100) : 0;
  }

  for (const level of COGNITIVE_LEVELS) {
    byLevel[level].points = round2(byLevel[level].points);
    byLevel[level].percent =
      totalPoints > 0 ? Math.round((byLevel[level].points / totalPoints) * 100) : 0;
  }

  return {
    totalQuestions,
    totalPoints,
    deltaFromTen,
    isExactTen,
    byType,
    byLevel,
    topicTotals,
  };
}

export function normalizeLoadedMatrix(
  raw: unknown,
  fallbackStandard: StandardType = "cv7991"
): ExamMatrixConfig {
  if (!raw || typeof raw !== "object") {
    return createPresetMatrix(fallbackStandard);
  }

  const obj = raw as Partial<ExamMatrixConfig>;
  const standard: StandardType =
    obj.standard === "tt27" || obj.standard === "cv7991"
      ? obj.standard
      : fallbackStandard;

  const preset = createPresetMatrix(standard);
  const pointsPerQuestion: Record<QuestionType, number> = {
    multiple_choice:
      Number(obj.pointsPerQuestion?.multiple_choice) ||
      preset.pointsPerQuestion.multiple_choice,
    true_false_4:
      Number(obj.pointsPerQuestion?.true_false_4) ||
      preset.pointsPerQuestion.true_false_4,
    short_answer:
      Number(obj.pointsPerQuestion?.short_answer) ||
      preset.pointsPerQuestion.short_answer,
    essay:
      Number(obj.pointsPerQuestion?.essay) || preset.pointsPerQuestion.essay,
  };

  const topics: MatrixTopicRow[] = Array.isArray(obj.topics)
    ? obj.topics.map((item, idx) => {
        const empty = createEmptyCounts();
        for (const qType of QUESTION_TYPES) {
          for (const level of COGNITIVE_LEVELS) {
            const val = Number(item?.counts?.[qType]?.[level] ?? 0);
            empty[qType][level] = Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
          }
        }
        return {
          id: typeof item?.id === "string" && item.id ? item.id : `topic-${idx + 1}`,
          topic: typeof item?.topic === "string" ? item.topic : "",
          requirement:
            typeof item?.requirement === "string" ? item.requirement : "",
          counts: empty,
        };
      })
    : preset.topics;

  const validTopics = topics.length > 0 ? topics : preset.topics;

  let enabledTypes: QuestionType[];
  if (Array.isArray(obj.enabledTypes) && obj.enabledTypes.length > 0) {
    const rawSet = new Set(obj.enabledTypes);
    enabledTypes = QUESTION_TYPES.filter((qType) => rawSet.has(qType));
    if (enabledTypes.length === 0) enabledTypes = [...preset.enabledTypes!];
  } else {
    const defaultSet = new Set(preset.enabledTypes ?? QUESTION_TYPES);
    for (const row of validTopics) {
      for (const qType of QUESTION_TYPES) {
        if (COGNITIVE_LEVELS.some((lvl) => (row.counts[qType][lvl] || 0) > 0)) {
          defaultSet.add(qType);
        }
      }
    }
    enabledTypes = QUESTION_TYPES.filter((qType) => defaultSet.has(qType));
  }

  return {
    standard,
    enabledTypes,
    pointsPerQuestion,
    topics: validTopics,
  };
}

