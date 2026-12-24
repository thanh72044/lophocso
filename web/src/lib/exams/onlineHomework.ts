import ExcelJS from "exceljs";
import {
  QUESTION_TYPE_LABELS,
  round2,
  type QuestionType,
  type TrueFalseScoring,
} from "@/lib/exams/matrix";
import {
  extractQuestionImage,
  type ExamQuestionRecord,
} from "@/lib/exams/questions";
import {
  buildStudentResultReview,
  computeSafeNumericScore,
  filterAutoGradableQuestions,
  formatCorrectAnswerLabel,
  gradeLiveAnswer,
  sanitizeQuestionForStudent,
  type GradedAnswerRecord,
  type LiveSubmittedAnswer,
  type StudentQuestionReviewItem,
  type StudentSafeQuestion,
} from "@/lib/game/liveGame";

export interface OnlineHomeworkSettings {
  durationMinutes: number;
  /** ISO datetime string (hoặc null nếu không giới hạn hạn nộp) */
  deadlineAt: string | null;
  showReviewAfterSubmit: boolean;
  instructions: string;
}

export interface HomeworkClassTeamOption {
  /** Giá trị lưu vào cột student_submissions.class_name (VD: "8A1 - Tổ 1" hoặc "8A1") */
  value: string;
  /** Nhãn hiển thị trong dropdown chọn lớp/tổ */
  label: string;
  /** Nhóm theo lớp (dùng cho optgroup khi đề dùng chung nhiều lớp) */
  groupLabel?: string;
}

export interface ClassWithTeamsInput {
  id: string;
  name: string;
  grade?: string | null;
  teams: readonly string[];
}

/**
 * Tạo danh sách lựa chọn Lớp / Tổ hợp lệ cho màn hình học sinh làm bài Online.
 * - Nếu đề gắn với 1 lớp cụ thể: chỉ hiển thị lớp đó và các Tổ hiện có của lớp đó.
 * - Nếu đề dùng chung cả khối: hiển thị các lớp hiện có (ưu tiên khớp khối) cùng Tổ của từng lớp.
 */
export function buildHomeworkClassTeamOptions(params: {
  linkedClass?: { id?: string; name?: string } | null;
  examGrade?: string | null;
  classes: readonly ClassWithTeamsInput[];
}): {
  linkedClassName: string | null;
  options: HomeworkClassTeamOption[];
  defaultValue: string;
} {
  const cleanTeamList = (rawTeams: readonly string[]): string[] =>
    Array.from(
      new Set(
        rawTeams
          .map((t) => t.trim())
          .filter((t) => Boolean(t))
      )
    ).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));

  const linkedId = params.linkedClass?.id?.trim() ?? "";
  const linkedNameRaw = params.linkedClass?.name?.trim() ?? "";

  // Trường hợp 1: Đề thi gắn với 1 lớp cụ thể
  if (linkedId || linkedNameRaw) {
    const matched = params.classes.find(
      (c) =>
        (linkedId && c.id === linkedId) ||
        (linkedNameRaw &&
          c.name.trim().toLowerCase() === linkedNameRaw.toLowerCase())
    );
    const className = matched?.name.trim() || linkedNameRaw;
    const teams = matched ? cleanTeamList(matched.teams) : [];

    if (!className) {
      return { linkedClassName: null, options: [], defaultValue: "" };
    }

    const options: HomeworkClassTeamOption[] = [
      {
        value: className,
        label: teams.length > 0 ? `Lớp ${className} (không chọn tổ)` : `Lớp ${className}`,
      },
      ...teams.map((team) => ({
        value: `${className} - ${team}`,
        label: `${className} — ${team}`,
      })),
    ];

    return {
      linkedClassName: className,
      options,
      defaultValue: className,
    };
  }

  // Trường hợp 2: Đề dùng chung cả khối -> lọc theo khối nếu có lớp khớp, nếu không lấy tất cả lớp hiện có
  const normalizedExamGrade = (params.examGrade ?? "").trim().toLowerCase();
  const matchingGradeClasses = normalizedExamGrade
    ? params.classes.filter(
        (c) => (c.grade ?? "").trim().toLowerCase() === normalizedExamGrade
      )
    : [];
  const targetClasses =
    matchingGradeClasses.length > 0 ? matchingGradeClasses : params.classes;

  const sortedClasses = [...targetClasses].sort((a, b) =>
    a.name.localeCompare(b.name, "vi", { numeric: true })
  );

  const options: HomeworkClassTeamOption[] = [];
  for (const cls of sortedClasses) {
    const className = cls.name.trim();
    if (!className) continue;
    const teams = cleanTeamList(cls.teams);
    const groupLabel =
      sortedClasses.length > 1 ? `Lớp ${className}` : undefined;

    options.push({
      value: className,
      label:
        teams.length > 0
          ? `Lớp ${className} (chung)`
          : `Lớp ${className}`,
      ...(groupLabel ? { groupLabel } : {}),
    });

    for (const team of teams) {
      options.push({
        value: `${className} - ${team}`,
        label: `${className} — ${team}`,
        ...(groupLabel ? { groupLabel } : {}),
      });
    }
  }

  return {
    linkedClassName: sortedClasses.length === 1 ? sortedClasses[0].name.trim() : null,
    options,
    defaultValue: sortedClasses.length === 1 ? sortedClasses[0].name.trim() : "",
  };
}

export interface StudentSafeEssayQuestion {
  id: string;
  index: number;
  total: number;
  question_type: "essay";
  topic: string | null;
  points: number;
  content: string;
  imageUrl?: string;
  imageCaption?: string;
}

export type StudentSafeHomeworkQuestion =
  | StudentSafeQuestion
  | StudentSafeEssayQuestion;

export interface HomeworkSubmissionBlob {
  kind: "online_homework";
  durationSeconds: number;
  correctCount: number;
  totalGradable: number;
  earnedPoints: number;
  totalGradablePoints: number;
  answers: Record<string, GradedAnswerRecord>;
  essayResponses: Record<string, string>;
}

export interface HomeworkSubmissionRow {
  id: string;
  student_name: string;
  class_name: string | null;
  score: number;
  answers_json: unknown;
  submitted_at: string;
}

export interface TopWrongQuestionStat {
  questionId: string;
  questionNumber: number;
  questionType: Exclude<QuestionType, "essay">;
  topic: string | null;
  content: string;
  correctAnswerText: string;
  totalAttempts: number;
  wrongCount: number;
  correctCount: number;
  wrongRatePct: number;
}

export interface HomeworkAnalyticsSummary {
  totalSubmissions: number;
  averageScore: number;
  highestScore: number;
  lowestScore: number;
  passCount: number;
  passRatePct: number;
  distribution: {
    excellent: number; // >= 8
    good: number; // 6.5 - 7.99
    average: number; // 5 - 6.49
    below: number; // < 5
  };
  topWrongQuestions: TopWrongQuestionStat[];
  allQuestionStats: TopWrongQuestionStat[];
}

export function extractOnlineHomeworkSettings(
  matrixJson: unknown,
  fallbackDurationMinutes = 45
): OnlineHomeworkSettings {
  const root =
    matrixJson && typeof matrixJson === "object" && !Array.isArray(matrixJson)
      ? (matrixJson as Record<string, unknown>)
      : {};
  const raw =
    root.onlineHomework &&
    typeof root.onlineHomework === "object" &&
    !Array.isArray(root.onlineHomework)
      ? (root.onlineHomework as Record<string, unknown>)
      : {};

  const rawDuration = Number(raw.durationMinutes);
  const durationMinutes =
    Number.isFinite(rawDuration) && rawDuration >= 1 && rawDuration <= 240
      ? Math.round(rawDuration)
      : Math.max(5, Math.min(180, Math.round(fallbackDurationMinutes) || 45));

  const deadlineRaw =
    typeof raw.deadlineAt === "string" ? raw.deadlineAt.trim() : "";
  const deadlineAt =
    deadlineRaw && !Number.isNaN(Date.parse(deadlineRaw))
      ? new Date(deadlineRaw).toISOString()
      : null;

  const showReviewAfterSubmit =
    typeof raw.showReviewAfterSubmit === "boolean"
      ? raw.showReviewAfterSubmit
      : true;

  const instructions =
    typeof raw.instructions === "string"
      ? raw.instructions.trim().slice(0, 500)
      : "";

  return {
    durationMinutes,
    deadlineAt,
    showReviewAfterSubmit,
    instructions,
  };
}

export function mergeOnlineHomeworkSettingsIntoMatrixJson(
  matrixJson: unknown,
  settings: OnlineHomeworkSettings
): Record<string, unknown> {
  const base =
    matrixJson && typeof matrixJson === "object" && !Array.isArray(matrixJson)
      ? { ...(matrixJson as Record<string, unknown>) }
      : {};
  return {
    ...base,
    onlineHomework: {
      durationMinutes: Math.max(
        1,
        Math.min(240, Math.round(settings.durationMinutes) || 45)
      ),
      deadlineAt: settings.deadlineAt,
      showReviewAfterSubmit: Boolean(settings.showReviewAfterSubmit),
      instructions: settings.instructions.trim().slice(0, 500),
    },
  };
}

/** Kiểm tra bài thi online đã quá hạn nộp hay chưa (có cộng biên độ graceSeconds cho độ trễ mạng). */
export function isHomeworkDeadlinePassed(
  deadlineAt: string | null,
  nowMs: number,
  graceSeconds = 0
): boolean {
  if (!deadlineAt) return false;
  const deadlineMs = Date.parse(deadlineAt);
  if (Number.isNaN(deadlineMs)) return false;
  return nowMs > deadlineMs + graceSeconds * 1000;
}

/** Tạo danh sách câu hỏi an toàn cho trang /test/[shareCode] (xóa sạch đáp án đúng, biểu điểm & lời giải). */
export function sanitizeHomeworkQuestionsForStudent(
  questions: readonly ExamQuestionRecord[]
): StudentSafeHomeworkQuestion[] {
  const total = questions.length;
  const list: StudentSafeHomeworkQuestion[] = [];
  questions.forEach((q, idx) => {
    if (q.question_type === "essay") {
      const image = extractQuestionImage(q.answer_data);
      list.push({
        id: q.id,
        index: idx,
        total,
        question_type: "essay",
        topic: q.topic,
        points: q.points,
        content: q.content,
        ...(image.imageUrl ? { imageUrl: image.imageUrl } : {}),
        ...(image.imageCaption ? { imageCaption: image.imageCaption } : {}),
      });
    } else {
      const safe = sanitizeQuestionForStudent(q, idx, total);
      if (safe) list.push(safe);
    }
  });
  return list;
}

/**
 * Chấm toàn bộ bài thi Online hoàn toàn trên Server.
 * Hỗ trợ đủ Trắc nghiệm A/B/C/D, Đúng/Sai 4 ý (lũy tiến CV 7991 hoặc cộng từng ý) và Trả lời ngắn.
 */
export function gradeHomeworkSubmission(params: {
  questions: readonly ExamQuestionRecord[];
  submittedAnswers: Record<string, LiveSubmittedAnswer>;
  essayResponses?: Record<string, string>;
  trueFalseScoring?: TrueFalseScoring;
  durationSeconds?: number;
  nowIso?: string;
}): {
  score: number;
  blob: HomeworkSubmissionBlob;
  reviewItems: StudentQuestionReviewItem[];
} {
  const gradable = filterAutoGradableQuestions(params.questions);
  const gradedMap: Record<string, GradedAnswerRecord> = {};
  let correctCount = 0;
  let earnedPoints = 0;
  const totalGradablePoints = round2(
    gradable.reduce((sum, q) => sum + (Number(q.points) || 0), 0)
  );
  const nowIso = params.nowIso ?? new Date().toISOString();

  for (const question of gradable) {
    const submitted = params.submittedAnswers[question.id];
    if (!submitted) continue;

    const result = gradeLiveAnswer({
      question,
      submitted,
      trueFalseScoring: params.trueFalseScoring,
      elapsedMs: 0,
      timeLimitSec: 30,
    });

    if (result.isCorrect) correctCount += 1;
    earnedPoints = round2(earnedPoints + result.earnedExamPoints);

    gradedMap[question.id] = {
      questionId: question.id,
      questionType: question.question_type as Exclude<QuestionType, "essay">,
      submitted,
      isCorrect: result.isCorrect,
      accuracy: result.accuracy,
      earnedExamPoints: result.earnedExamPoints,
      livePoints: result.livePoints,
      answeredAt: nowIso,
    };
  }

  const cleanEssays: Record<string, string> = {};
  if (params.essayResponses) {
    for (const q of params.questions) {
      if (q.question_type !== "essay") continue;
      const text = params.essayResponses[q.id];
      if (typeof text === "string" && text.trim()) {
        cleanEssays[q.id] = text.trim().slice(0, 4000);
      }
    }
  }

  const score = computeSafeNumericScore(gradedMap, totalGradablePoints);
  const blob: HomeworkSubmissionBlob = {
    kind: "online_homework",
    durationSeconds: Math.max(0, Math.round(Number(params.durationSeconds) || 0)),
    correctCount,
    totalGradable: gradable.length,
    earnedPoints,
    totalGradablePoints,
    answers: gradedMap,
    essayResponses: cleanEssays,
  };

  const reviewItems = buildStudentResultReview(gradable, gradedMap);
  return { score, blob, reviewItems };
}

export function parseHomeworkSubmissionBlob(
  raw: unknown
): HomeworkSubmissionBlob {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const answers =
    obj.answers && typeof obj.answers === "object" && !Array.isArray(obj.answers)
      ? (obj.answers as Record<string, GradedAnswerRecord>)
      : {};
  const essayResponses =
    obj.essayResponses &&
    typeof obj.essayResponses === "object" &&
    !Array.isArray(obj.essayResponses)
      ? (obj.essayResponses as Record<string, string>)
      : {};

  return {
    kind: "online_homework",
    durationSeconds: Number.isFinite(Number(obj.durationSeconds))
      ? Number(obj.durationSeconds)
      : 0,
    correctCount: Number.isFinite(Number(obj.correctCount))
      ? Number(obj.correctCount)
      : Object.values(answers).filter((a) => a.isCorrect).length,
    totalGradable: Number.isFinite(Number(obj.totalGradable))
      ? Number(obj.totalGradable)
      : 0,
    earnedPoints: Number.isFinite(Number(obj.earnedPoints))
      ? Number(obj.earnedPoints)
      : 0,
    totalGradablePoints: Number.isFinite(Number(obj.totalGradablePoints))
      ? Number(obj.totalGradablePoints)
      : 0,
    answers,
    essayResponses,
  };
}

/**
 * Thống kê toàn diện điểm số lớp & tìm Top 5 câu cả lớp sai nhiều nhất.
 */
export function buildHomeworkAnalytics(
  questions: readonly ExamQuestionRecord[],
  submissions: readonly HomeworkSubmissionRow[]
): HomeworkAnalyticsSummary {
  const gradable = filterAutoGradableQuestions(questions);
  const totalSubmissions = submissions.length;

  const scores = submissions.map((s) => Number(s.score) || 0);
  const averageScore =
    totalSubmissions > 0
      ? round2(scores.reduce((sum, v) => sum + v, 0) / totalSubmissions)
      : 0;
  const highestScore = totalSubmissions > 0 ? round2(Math.max(...scores)) : 0;
  const lowestScore = totalSubmissions > 0 ? round2(Math.min(...scores)) : 0;

  let passCount = 0;
  const distribution = { excellent: 0, good: 0, average: 0, below: 0 };
  for (const s of scores) {
    if (s >= 5) passCount += 1;
    if (s >= 8) distribution.excellent += 1;
    else if (s >= 6.5) distribution.good += 1;
    else if (s >= 5) distribution.average += 1;
    else distribution.below += 1;
  }

  const passRatePct =
    totalSubmissions > 0 ? Math.round((passCount / totalSubmissions) * 100) : 0;

  const allQuestionStats: TopWrongQuestionStat[] = gradable.map((q, idx) => {
    let correctCount = 0;
    let wrongCount = 0;

    for (const sub of submissions) {
      const blob = parseHomeworkSubmissionBlob(sub.answers_json);
      const ans = blob.answers[q.id];
      if (ans?.isCorrect) {
        correctCount += 1;
      } else {
        // Không trả lời hoặc trả lời chưa đúng hoàn toàn -> tính vào nhóm cần chữa bài
        wrongCount += 1;
      }
    }

    const wrongRatePct =
      totalSubmissions > 0
        ? Math.round((wrongCount / totalSubmissions) * 100)
        : 0;

    return {
      questionId: q.id,
      questionNumber: idx + 1,
      questionType: q.question_type as Exclude<QuestionType, "essay">,
      topic: q.topic,
      content: q.content,
      correctAnswerText: formatCorrectAnswerLabel(q),
      totalAttempts: totalSubmissions,
      wrongCount,
      correctCount,
      wrongRatePct,
    };
  });

  const topWrongQuestions = [...allQuestionStats]
    .filter((item) => item.wrongCount > 0)
    .sort(
      (a, b) =>
        b.wrongRatePct - a.wrongRatePct ||
        b.wrongCount - a.wrongCount ||
        a.questionNumber - b.questionNumber
    )
    .slice(0, 5);

  return {
    totalSubmissions,
    averageScore,
    highestScore,
    lowestScore,
    passCount,
    passRatePct,
    distribution,
    topWrongQuestions,
    allQuestionStats,
  };
}

function formatDurationShort(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return m > 0 ? `${m}p ${s}s` : `${s}s`;
}

/**
 * Xuất file Excel (.xlsx) gồm 2 sheet:
 * - Sheet 1: Bảng điểm chi tiết từng học sinh & kết quả từng câu.
 * - Sheet 2: Thống kê Top câu sai nhiều nhất để giáo viên chữa bài.
 */
export async function buildHomeworkExcelBuffer(params: {
  examTitle: string;
  subject: string;
  grade: string;
  questions: readonly ExamQuestionRecord[];
  submissions: readonly HomeworkSubmissionRow[];
}): Promise<Buffer> {
  const gradable = filterAutoGradableQuestions(params.questions);
  const analytics = buildHomeworkAnalytics(params.questions, params.submissions);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "LớpHọcSố";
  workbook.created = new Date();

  // Sheet 1: Bảng điểm chi tiết
  const scoreSheet = workbook.addWorksheet("Bảng điểm chi tiết");
  scoreSheet.addRow([`BẢNG ĐIỂM THI ONLINE — ${params.examTitle.toUpperCase()}`]);
  scoreSheet.getRow(1).font = { bold: true, size: 14 };
  scoreSheet.addRow([
    `Môn: ${params.subject || "—"} | Khối: ${params.grade || "—"} | Đã nộp: ${analytics.totalSubmissions} bài | Điểm TB: ${analytics.averageScore} | Cao nhất: ${analytics.highestScore} | Đạt (>=5): ${analytics.passRatePct}%`,
  ]);
  scoreSheet.addRow([]);

  const headers = [
    "STT",
    "Họ và tên học sinh",
    "Lớp / Tổ",
    "Điểm (thang 10)",
    "Số câu đúng",
    "Thời gian làm",
    "Thời điểm nộp",
    ...gradable.map((_, idx) => `Câu ${idx + 1}`),
  ];
  const headerRow = scoreSheet.addRow(headers);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0D9488" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  const sortedSubs = [...params.submissions].sort(
    (a, b) =>
      (Number(b.score) || 0) - (Number(a.score) || 0) ||
      a.student_name.localeCompare(b.student_name, "vi")
  );

  sortedSubs.forEach((sub, idx) => {
    const blob = parseHomeworkSubmissionBlob(sub.answers_json);
    const submittedDate = sub.submitted_at
      ? new Date(sub.submitted_at).toLocaleString("vi-VN")
      : "";
    const rowValues: (string | number)[] = [
      idx + 1,
      sub.student_name,
      sub.class_name ?? "",
      Number(sub.score) || 0,
      `${blob.correctCount}/${gradable.length}`,
      formatDurationShort(blob.durationSeconds),
      submittedDate,
      ...gradable.map((q) => {
        const ans = blob.answers[q.id];
        if (!ans) return "—";
        if (ans.isCorrect) return "Đúng";
        if (ans.accuracy > 0) return `${Math.round(ans.accuracy * 100)}%`;
        return "Sai";
      }),
    ];
    scoreSheet.addRow(rowValues);
  });

  scoreSheet.columns = [
    { width: 6 },
    { width: 28 },
    { width: 14 },
    { width: 16 },
    { width: 14 },
    { width: 14 },
    { width: 22 },
    ...gradable.map(() => ({ width: 10 })),
  ];

  // Sheet 2: Top câu sai nhiều nhất
  const wrongSheet = workbook.addWorksheet("Câu sai nhiều nhất");
  wrongSheet.addRow([
    `THỐNG KÊ TỶ LỆ SAI TỪNG CÂU (XẾP TỪ SAI NHIỀU NHẤT) — ${params.examTitle}`,
  ]);
  wrongSheet.getRow(1).font = { bold: true, size: 13 };
  wrongSheet.addRow([]);

  const wrongHeader = wrongSheet.addRow([
    "Top",
    "Câu số",
    "Dạng câu hỏi",
    "Chủ đề",
    "Nội dung câu hỏi",
    "Đáp án đúng",
    "Số HS sai / bỏ trống",
    "Tỷ lệ sai (%)",
  ]);
  wrongHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  wrongHeader.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEA580C" },
    };
  });

  const orderedWrong = [...analytics.allQuestionStats].sort(
    (a, b) => b.wrongRatePct - a.wrongRatePct || b.wrongCount - a.wrongCount
  );
  orderedWrong.forEach((item, idx) => {
    wrongSheet.addRow([
      idx + 1,
      `Câu ${item.questionNumber}`,
      QUESTION_TYPE_LABELS[item.questionType].short,
      item.topic ?? "",
      item.content,
      item.correctAnswerText,
      `${item.wrongCount}/${item.totalAttempts}`,
      `${item.wrongRatePct}%`,
    ]);
  });

  wrongSheet.columns = [
    { width: 7 },
    { width: 10 },
    { width: 22 },
    { width: 22 },
    { width: 48 },
    { width: 26 },
    { width: 20 },
    { width: 14 },
  ];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

