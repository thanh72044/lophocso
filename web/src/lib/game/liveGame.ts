import {
  round2,
  type QuestionType,
  type TrueFalseScoring,
} from "@/lib/exams/matrix";
import {
  extractQuestionImage,
  normalizeAnswerData,
  type ExamQuestionRecord,
  type MultipleChoiceAnswerData,
  type ShortAnswerData,
  type TrueFalse4AnswerData,
} from "@/lib/exams/questions";

export type LiveGameStatus = "waiting" | "playing" | "finished";
export type AdmissionStatus = "approved" | "pending";

export interface StudentSafeQuestion {
  id: string;
  index: number;
  total: number;
  question_type: Exclude<QuestionType, "essay">;
  topic: string | null;
  points: number;
  content: string;
  imageUrl?: string;
  imageCaption?: string;
  /** Chỉ chứa nội dung 4 phương án — KHÔNG chứa correctIndex */
  options?: [string, string, string, string];
  /** Chỉ chứa nội dung 4 nhận định — KHÔNG chứa isTrue */
  statements?: [string, string, string, string];
}

export type LiveSubmittedAnswer =
  | { type: "multiple_choice"; selectedIndex: number }
  | { type: "true_false_4"; choices: [boolean, boolean, boolean, boolean] }
  | { type: "short_answer"; text: string };

export interface GradedAnswerRecord {
  questionId: string;
  questionType: Exclude<QuestionType, "essay">;
  submitted: LiveSubmittedAnswer;
  isCorrect: boolean;
  accuracy: number; // 0..1
  earnedExamPoints: number;
  livePoints: number;
  answeredAt: string;
}

export interface SubmissionAnswersBlob {
  _token: string;
  admissionStatus: AdmissionStatus;
  livePoints: number;
  correctCount: number;
  streak: number;
  answers: Record<string, GradedAnswerRecord>;
}

export interface PendingPlayerEntry {
  submissionId: string;
  studentName: string;
  className: string | null;
  requestedAt?: string;
}

export interface StudentQuestionReviewItem {
  questionId: string;
  index: number;
  content: string;
  questionType: Exclude<QuestionType, "essay">;
  answered: boolean;
  isCorrect: boolean;
  accuracy: number;
  livePointsEarned: number;
  correctAnswerText: string;
  explanation: string | null;
}

export interface LiveLeaderboardEntry {
  submissionId: string;
  studentName: string;
  className: string | null;
  livePoints: number;
  score: number;
  correctCount: number;
  answeredCount: number;
  streak: number;
  rank: number;
}

export const AUTO_GRADABLE_TYPES = new Set<QuestionType>([
  "multiple_choice",
  "true_false_4",
  "short_answer",
]);

/** Tạo mã PIN 6 số (100000..999999) dùng để học sinh nhập vào phòng Game Live. */
export function generateSixDigitPin(randomFn: () => number = Math.random): string {
  const num = 100000 + Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * 900000);
  return String(num);
}

/** Chuẩn hóa mã PIN người dùng nhập (chỉ giữ chữ số, đúng 6 số). */
export function normalizePinCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

/** Định dạng mã PIN 6 số cho dễ đọc trên Tivi (VD: "482 915"). */
export function formatPinDisplay(pin: string): string {
  const clean = normalizePinCode(pin);
  if (clean.length !== 6) return clean;
  return `${clean.slice(0, 3)} ${clean.slice(3)}`;
}

/** Chỉ lấy các câu hỏi tự chấm được (Trắc nghiệm A/B/C/D, Đúng/Sai 4 ý, Trả lời ngắn). */
export function filterAutoGradableQuestions(
  questions: readonly ExamQuestionRecord[]
): ExamQuestionRecord[] {
  return questions.filter((q) => AUTO_GRADABLE_TYPES.has(q.question_type));
}

/**
 * Bảo mật đáp án: chuyển 1 câu hỏi sang phiên bản an toàn cho trình duyệt học sinh,
 * xóa hoàn toàn correctIndex, isTrue, answer, acceptVariants, rubric và explanation.
 */
export function sanitizeQuestionForStudent(
  question: ExamQuestionRecord,
  index: number,
  total: number
): StudentSafeQuestion | null {
  if (question.question_type === "essay") return null;

  const image = extractQuestionImage(question.answer_data);
  const base: StudentSafeQuestion = {
    id: question.id,
    index,
    total,
    question_type: question.question_type,
    topic: question.topic,
    points: question.points,
    content: question.content,
    ...(image.imageUrl ? { imageUrl: image.imageUrl } : {}),
    ...(image.imageCaption ? { imageCaption: image.imageCaption } : {}),
  };

  if (question.question_type === "multiple_choice") {
    const mc = normalizeAnswerData(
      "multiple_choice",
      question.answer_data
    ) as MultipleChoiceAnswerData;
    return {
      ...base,
      options: [...mc.options] as [string, string, string, string],
    };
  }

  if (question.question_type === "true_false_4") {
    const tf = normalizeAnswerData(
      "true_false_4",
      question.answer_data
    ) as TrueFalse4AnswerData;
    return {
      ...base,
      statements: [
        tf.statements[0].text,
        tf.statements[1].text,
        tf.statements[2].text,
        tf.statements[3].text,
      ],
    };
  }

  return base;
}

/** Chuyển toàn bộ danh sách câu hỏi tự chấm sang phiên bản an toàn (xóa sạch đáp án) cho học sinh tự làm theo tốc độ riêng. */
export function sanitizeAllQuestionsForStudent(
  questions: readonly ExamQuestionRecord[]
): StudentSafeQuestion[] {
  const gradable = filterAutoGradableQuestions(questions);
  const result: StudentSafeQuestion[] = [];
  gradable.forEach((q, idx) => {
    const safe = sanitizeQuestionForStudent(q, idx, gradable.length);
    if (safe) result.push(safe);
  });
  return result;
}

/** Tạo chuỗi đáp án đúng dạng dễ đọc (CHỈ dùng khi phòng Game đã kết thúc status === 'finished'). */
export function formatCorrectAnswerLabel(question: ExamQuestionRecord): string {
  if (question.question_type === "multiple_choice") {
    const mc = normalizeAnswerData(
      "multiple_choice",
      question.answer_data
    ) as MultipleChoiceAnswerData;
    const letters = ["A", "B", "C", "D"];
    const letter = letters[mc.correctIndex] ?? "A";
    return `${letter}. ${mc.options[mc.correctIndex] ?? ""}`.trim();
  }
  if (question.question_type === "true_false_4") {
    const tf = normalizeAnswerData(
      "true_false_4",
      question.answer_data
    ) as TrueFalse4AnswerData;
    const labels = ["a", "b", "c", "d"];
    return tf.statements
      .map((st, idx) => `${labels[idx]}) ${st.isTrue ? "Đúng" : "Sai"}`)
      .join(" · ");
  }
  if (question.question_type === "short_answer") {
    const sa = normalizeAnswerData(
      "short_answer",
      question.answer_data
    ) as ShortAnswerData;
    return sa.answer;
  }
  return "";
}

/** Tổng hợp bảng xem lại kết quả từng câu cho học sinh sau khi hết giờ / kết thúc sớm. */
export function buildStudentResultReview(
  gradableQuestions: readonly ExamQuestionRecord[],
  answers: Record<string, GradedAnswerRecord>
): StudentQuestionReviewItem[] {
  return gradableQuestions
    .filter((q) => q.question_type !== "essay")
    .map((q, idx) => {
      const graded = answers[q.id];
      return {
        questionId: q.id,
        index: idx,
        content: q.content,
        questionType: q.question_type as Exclude<QuestionType, "essay">,
        answered: Boolean(graded),
        isCorrect: Boolean(graded?.isCorrect),
        accuracy: graded?.accuracy ?? 0,
        livePointsEarned: graded?.livePoints ?? 0,
        correctAnswerText: formatCorrectAnswerLabel(q),
        explanation: q.explanation,
      };
    });
}

/** Chuẩn hóa chuỗi trả lời ngắn (bỏ khoảng trắng thừa, không phân biệt hoa thường, chuẩn hóa dấu ,/.). */
export function normalizeShortAnswerText(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, " ").toLowerCase();
  // Nếu là số có dấu phẩy thập phân kiểu Việt Nam (VD: "2,5") -> đổi thành "2.5"
  if (/^-?\d+,\d+$/.test(collapsed)) {
    return collapsed.replace(",", ".");
  }
  return collapsed;
}

/**
 * Chấm điểm 1 câu trả lời của học sinh hoàn toàn trên Server.
 * - Trả về độ chính xác (0..1), điểm theo thang bài thi và điểm Game Live (tối đa 1000 + thưởng tốc độ).
 */
export function gradeLiveAnswer(params: {
  question: ExamQuestionRecord;
  submitted: LiveSubmittedAnswer;
  trueFalseScoring?: TrueFalseScoring;
  elapsedMs?: number;
  timeLimitSec?: number;
}): {
  isCorrect: boolean;
  accuracy: number;
  earnedExamPoints: number;
  livePoints: number;
} {
  const {
    question,
    submitted,
    trueFalseScoring = "progressive",
    elapsedMs = 0,
    timeLimitSec = 30,
  } = params;

  let accuracy = 0;

  if (
    question.question_type === "multiple_choice" &&
    submitted.type === "multiple_choice"
  ) {
    const mc = normalizeAnswerData(
      "multiple_choice",
      question.answer_data
    ) as MultipleChoiceAnswerData;
    accuracy = submitted.selectedIndex === mc.correctIndex ? 1 : 0;
  } else if (
    question.question_type === "true_false_4" &&
    submitted.type === "true_false_4"
  ) {
    const tf = normalizeAnswerData(
      "true_false_4",
      question.answer_data
    ) as TrueFalse4AnswerData;
    let matchedCount = 0;
    for (let i = 0; i < 4; i++) {
      if (Boolean(submitted.choices[i]) === Boolean(tf.statements[i].isTrue)) {
        matchedCount += 1;
      }
    }
    if (trueFalseScoring === "per_statement") {
      accuracy = matchedCount / 4;
    } else {
      // Thang điểm lũy tiến Công văn 7991: 1 ý = 10%, 2 ý = 25%, 3 ý = 50%, 4 ý = 100%
      const progressiveMap = [0, 0.1, 0.25, 0.5, 1];
      accuracy = progressiveMap[matchedCount] ?? 0;
    }
  } else if (
    question.question_type === "short_answer" &&
    submitted.type === "short_answer"
  ) {
    const sa = normalizeAnswerData(
      "short_answer",
      question.answer_data
    ) as ShortAnswerData;
    const studentNorm = normalizeShortAnswerText(submitted.text);
    if (studentNorm) {
      const accepted = [sa.answer, ...sa.acceptVariants]
        .map(normalizeShortAnswerText)
        .filter(Boolean);
      accuracy = accepted.includes(studentNorm) ? 1 : 0;
    }
  }

  const isCorrect = accuracy >= 1;
  const earnedExamPoints = round2((Number(question.points) || 0) * accuracy);

  // Điểm Game Live kiểu Kahoot: 600 điểm nền + tối đa 400 điểm thưởng tốc độ (nhân với accuracy)
  const limitMs = Math.max(5000, timeLimitSec * 1000);
  const clampedElapsed = Math.max(0, Math.min(limitMs, elapsedMs));
  const speedRatio = 1 - clampedElapsed / limitMs;
  const livePoints =
    accuracy > 0 ? Math.round((600 + 400 * speedRatio) * accuracy) : 0;

  return {
    isCorrect,
    accuracy,
    earnedExamPoints,
    livePoints,
  };
}

export function parseSubmissionAnswersBlob(
  raw: unknown
): SubmissionAnswersBlob {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const rawAnswers =
    obj.answers && typeof obj.answers === "object" && !Array.isArray(obj.answers)
      ? (obj.answers as Record<string, GradedAnswerRecord>)
      : {};
  const admissionStatus: AdmissionStatus =
    obj.admissionStatus === "pending" ? "pending" : "approved";
  return {
    _token: typeof obj._token === "string" ? obj._token : "",
    admissionStatus,
    livePoints: Number.isFinite(Number(obj.livePoints))
      ? Number(obj.livePoints)
      : 0,
    correctCount: Number.isFinite(Number(obj.correctCount))
      ? Number(obj.correctCount)
      : 0,
    streak: Number.isFinite(Number(obj.streak)) ? Number(obj.streak) : 0,
    answers: rawAnswers,
  };
}

/** Tách riêng học sinh đã được vào phòng (`approved`) và học sinh đang chờ duyệt (`pending`). */
export function splitSubmissionsByAdmission<
  T extends {
    id: string;
    student_name: string;
    class_name: string | null;
    answers_json: unknown;
    submitted_at?: string;
  },
>(rows: readonly T[]): {
  approved: T[];
  pending: PendingPlayerEntry[];
} {
  const approved: T[] = [];
  const pending: PendingPlayerEntry[] = [];
  for (const row of rows) {
    const blob = parseSubmissionAnswersBlob(row.answers_json);
    if (blob.admissionStatus === "pending") {
      pending.push({
        submissionId: row.id,
        studentName: row.student_name,
        className: row.class_name,
        requestedAt: row.submitted_at,
      });
    } else {
      approved.push(row);
    }
  }
  return { approved, pending };
}

/** Tính điểm quy đổi an toàn (0..999.99) cho cột Postgres `student_submissions.score numeric(5,2)`. */
export function computeSafeNumericScore(
  answers: Record<string, GradedAnswerRecord>,
  totalExamPoints: number
): number {
  const earnedSum = Object.values(answers).reduce(
    (sum, item) => sum + (Number(item.earnedExamPoints) || 0),
    0
  );
  if (totalExamPoints <= 0) {
    return Math.min(999.99, round2(earnedSum));
  }
  const scaled10 = (earnedSum / totalExamPoints) * 10;
  return Math.max(0, Math.min(10, round2(scaled10)));
}

/** Xếp hạng bảng điểm Game Live theo `livePoints` giảm dần (có xử lý đồng hạng). */
export function rankLiveLeaderboard(
  rows: readonly {
    id: string;
    student_name: string;
    class_name: string | null;
    score: number;
    answers_json: unknown;
  }[]
): LiveLeaderboardEntry[] {
  const entries = rows.map((row) => {
    const blob = parseSubmissionAnswersBlob(row.answers_json);
    return {
      submissionId: row.id,
      studentName: row.student_name,
      className: row.class_name,
      livePoints: blob.livePoints,
      score: Number(row.score) || 0,
      correctCount: blob.correctCount,
      answeredCount: Object.keys(blob.answers).length,
      streak: blob.streak,
    };
  });

  entries.sort(
    (a, b) =>
      b.livePoints - a.livePoints ||
      b.correctCount - a.correctCount ||
      a.studentName.localeCompare(b.studentName, "vi")
  );

  let currentRank = 1;
  return entries.map((item, idx) => {
    if (idx > 0 && item.livePoints < entries[idx - 1].livePoints) {
      currentRank = idx + 1;
    }
    return {
      ...item,
      rank: currentRank,
    };
  });
}

/** Thống kê số học sinh đã trả lời câu hỏi hiện tại và phân bố chọn A/B/C/D (nếu là câu trắc nghiệm). */
export function computeQuestionResponseStats(
  rows: readonly { answers_json: unknown }[],
  questionId: string
): {
  answeredCount: number;
  correctCount: number;
  mcCounts: [number, number, number, number];
} {
  let answeredCount = 0;
  let correctCount = 0;
  const mcCounts: [number, number, number, number] = [0, 0, 0, 0];

  for (const row of rows) {
    const blob = parseSubmissionAnswersBlob(row.answers_json);
    const ans = blob.answers[questionId];
    if (!ans) continue;
    answeredCount += 1;
    if (ans.isCorrect) correctCount += 1;
    if (
      ans.submitted.type === "multiple_choice" &&
      ans.submitted.selectedIndex >= 0 &&
      ans.submitted.selectedIndex <= 3
    ) {
      mcCounts[ans.submitted.selectedIndex] += 1;
    }
  }

  return { answeredCount, correctCount, mcCounts };
}

