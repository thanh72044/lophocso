export const PARENT_COMMENT_PREFIX = "[NHAN_XET_PH]";
export const PAPER_SCORE_PREFIX = "[DIEM_GIAY]";
export const PARENT_PHONE_PREFIX = "[SDT_PH]";

export type CommentTone = "than_thien" | "khich_le" | "trang_trong";

export const COMMENT_TONE_LABELS: Record<CommentTone, string> = {
  than_thien: "Thân thiện, gần gũi",
  khich_le: "Khích lệ, động viên",
  trang_trong: "Trang trọng, chuẩn mực",
};

export interface ReportStudentRow {
  id: string;
  class_id: string;
  order_no: number;
  full_name: string;
  team_name: string | null;
  parent_share_code: string | null;
  total_stars: number;
}

export interface ReportBehaviorLogRow {
  id: string;
  student_id: string;
  points: number;
  reason: string;
  created_at: string;
}

export interface ReportSubmissionRow {
  id: string;
  exam_id: string;
  exam_title: string;
  exam_subject: string | null;
  mode: string;
  student_name: string;
  class_name: string | null;
  score: number;
  submitted_at: string;
}

export interface StudentBehaviorDigest {
  totalStars: number;
  positiveCount: number;
  positiveStars: number;
  negativeCount: number;
  negativeStars: number;
  recentPositiveReasons: string[];
  recentNegativeReasons: string[];
  recentLogs: ReportBehaviorLogRow[];
}

export interface StudentExamDigest {
  count: number;
  averageScore: number | null;
  highestScore: number | null;
  lowestScore: number | null;
  recentSubmissions: ReportSubmissionRow[];
}

export interface StudentReportBundle {
  student: ReportStudentRow;
  behavior: StudentBehaviorDigest;
  exams: StudentExamDigest;
  savedComment: string;
  savedCommentAt: string | null;
  /** SĐT phụ huynh đã lưu (chỉ chữ số, rỗng nếu chưa nhập) */
  parentPhone: string;
  /** Mã PIN 6 ký tự tự sinh cố định cho từng học sinh (dùng khi chưa có SĐT hoặc dự phòng) */
  lookupPin: string;
}

/** Mã hóa lời nhận xét phụ huynh để lưu gọn trong behavior_logs (points = 0, không cần migration SQL). */
export function encodeParentCommentReason(comment: string): string {
  const cleaned = comment.trim().slice(0, 1500);
  return `${PARENT_COMMENT_PREFIX}${cleaned}`;
}

export function isParentCommentLog(
  log: Pick<ReportBehaviorLogRow, "points" | "reason">
): boolean {
  return (
    Number(log.points) === 0 &&
    typeof log.reason === "string" &&
    log.reason.startsWith(PARENT_COMMENT_PREFIX)
  );
}

export function decodeParentCommentReason(reason: string): string {
  if (!reason.startsWith(PARENT_COMMENT_PREFIX)) return "";
  return reason.slice(PARENT_COMMENT_PREFIX.length).trim();
}

export interface PaperScorePayload {
  title: string;
  score: number;
  examDate: string; // ISO date hoặc YYYY-MM-DD
}

/** Chuẩn hóa điểm thi giấy từ chuỗi (hỗ trợ cả dấu phẩy kiểu Việt Nam như "8,5") sang số 0..10. */
export function parsePaperScoreValue(raw: unknown): number | null {
  const str = String(raw ?? "")
    .trim()
    .replace(",", ".");
  if (!str) return null;
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0 || num > 10) return null;
  return Math.round(num * 100) / 100;
}

export function encodePaperScoreReason(payload: PaperScorePayload): string {
  const cleanTitle = payload.title.trim().replace(/\s+/g, " ").slice(0, 100);
  const cleanScore = Math.max(0, Math.min(10, Math.round(payload.score * 100) / 100));
  const cleanDate = payload.examDate.trim() || new Date().toISOString();
  return `${PAPER_SCORE_PREFIX}${JSON.stringify({
    title: cleanTitle,
    score: cleanScore,
    examDate: cleanDate,
  })}`;
}

export function isPaperScoreLog(
  log: Pick<ReportBehaviorLogRow, "points" | "reason">
): boolean {
  return (
    Number(log.points) === 0 &&
    typeof log.reason === "string" &&
    log.reason.startsWith(PAPER_SCORE_PREFIX)
  );
}

export function decodePaperScoreLog(
  log: ReportBehaviorLogRow,
  studentName: string,
  className: string
): ReportSubmissionRow | null {
  if (!isPaperScoreLog(log)) return null;
  try {
    const raw = JSON.parse(log.reason.slice(PAPER_SCORE_PREFIX.length)) as {
      title?: unknown;
      score?: unknown;
      examDate?: unknown;
    };
    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    const score = parsePaperScoreValue(raw.score);
    if (!title || score === null) return null;
    const dateRaw =
      typeof raw.examDate === "string" && raw.examDate.trim()
        ? raw.examDate.trim()
        : log.created_at;
    return {
      id: log.id,
      exam_id: "paper",
      exam_title: title,
      exam_subject: null,
      mode: "paper_exam",
      student_name: studentName,
      class_name: className,
      score,
      submitted_at: dateRaw,
    };
  } catch {
    return null;
  }
}

/** Chuẩn hóa SĐT phụ huynh (chỉ giữ chữ số, hợp lệ 9–12 số; trả rỗng nếu xóa). */
export function normalizeParentPhone(raw: unknown): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 12) return "";
  return digits;
}

export function encodeParentPhoneReason(phoneDigits: string): string {
  return `${PARENT_PHONE_PREFIX}${normalizeParentPhone(phoneDigits)}`;
}

export function isParentPhoneLog(
  log: Pick<ReportBehaviorLogRow, "points" | "reason">
): boolean {
  return (
    Number(log.points) === 0 &&
    typeof log.reason === "string" &&
    log.reason.startsWith(PARENT_PHONE_PREFIX)
  );
}

export function decodeParentPhoneReason(reason: string): string {
  if (!reason.startsWith(PARENT_PHONE_PREFIX)) return "";
  return normalizeParentPhone(reason.slice(PARENT_PHONE_PREFIX.length));
}

/** Sinh mã PIN tra cứu 6 ký tự in hoa ổn định từ parent_share_code của học sinh (0đ, không cần cột mới). */
export function deriveStudentLookupPin(
  parentShareCode: string | null | undefined,
  fallbackId?: string
): string {
  const clean = (parentShareCode ?? "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (clean.length >= 6) return clean.slice(0, 6);
  const idClean = (fallbackId ?? "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return (clean + idClean).slice(0, 6).padEnd(6, "0");
}

/** Bỏ dấu tiếng Việt để hỗ trợ phụ huynh gõ nhanh trên điện thoại không bị kẹt vì thiếu dấu thanh. */
export function stripVietnameseAccents(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Đối chiếu bảo mật 2 yếu tố: Họ tên học sinh + (SĐT phụ huynh đầy đủ/4-6 số cuối HOẶC Mã PIN 6 ký tự).
 * Phải khớp ĐỒNG THỜI cả họ tên lẫn mã bí mật mới cho xem phiếu.
 */
export function verifyParentLookupMatch(params: {
  inputName: string;
  inputSecret: string;
  studentName: string;
  parentPhone: string;
  lookupPin: string;
}): boolean {
  const cleanInputName = stripVietnameseAccents(params.inputName);
  const cleanStudentName = stripVietnameseAccents(params.studentName);
  if (!cleanInputName || cleanInputName !== cleanStudentName) {
    return false;
  }

  const rawSecret = params.inputSecret.trim();
  if (!rawSecret) return false;

  // Kiểm tra khớp Mã PIN 6 ký tự (không phân biệt hoa/thường, bỏ khoảng trắng/dấu gạch)
  const cleanAlnum = rawSecret.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const expectedPin = params.lookupPin.trim().toUpperCase();
  if (expectedPin && cleanAlnum === expectedPin) {
    return true;
  }

  // Kiểm tra khớp SĐT phụ huynh (đầy đủ hoặc tối thiểu 4 số cuối)
  const savedPhone = normalizeParentPhone(params.parentPhone);
  const secretDigits = rawSecret.replace(/\D/g, "");
  if (savedPhone && secretDigits.length >= 4) {
    if (secretDigits === savedPhone) return true;
    if (secretDigits.length <= savedPhone.length && savedPhone.endsWith(secretDigits)) {
      return true;
    }
  }

  return false;
}

/** Tạo tin nhắn gửi 1 lần vào Nhóm Zalo chung của lớp kèm 1 link tra cứu bảo mật. */
export function buildZaloGroupLookupMessage(params: {
  className: string;
  schoolName: string;
  teacherName: string;
  lookupUrl: string;
  hasPhoneNumbers: boolean;
}): string {
  const lines: string[] = [];
  lines.push(`📢 THÔNG BÁO PHIẾU NHẬN XÉT HỌC TẬP — LỚP ${params.className.toUpperCase()}`);
  if (params.schoolName.trim()) {
    lines.push(`🏫 ${params.schoolName.trim()}`);
  }
  lines.push("");
  lines.push(
    `Kính gửi Quý Phụ huynh lớp ${params.className}, thầy/cô đã cập nhật điểm kiểm tra, điểm sao thi đua và lời nhận xét mới nhất của các em.`
  );
  lines.push("");
  lines.push(`🔗 Link tra cứu bảo mật (chỉ xem được phiếu của con mình):`);
  lines.push(params.lookupUrl);
  lines.push("");
  lines.push("🔐 Hướng dẫn mở phiếu:");
  lines.push("1. Bấm vào đường link trên (không cần đăng nhập).");
  lines.push(
    params.hasPhoneNumbers
      ? "2. Nhập Họ và tên con + 4 số cuối SĐT Phụ huynh (hoặc Mã PIN 6 ký tự thầy/cô đã cấp)."
      : "2. Nhập Họ và tên con + Mã PIN 6 ký tự riêng thầy/cô đã phát cho gia đình."
  );
  if (params.teacherName.trim()) {
    lines.push("");
    lines.push(`Trân trọng cảm ơn Quý Phụ huynh!\n— GV ${params.teacherName.trim()}`);
  }
  return lines.join("\n");
}

/** Phân tích danh sách dán nhanh từ Excel dạng "Họ tên <tab/phẩy/gạch> SĐT" để gán nhanh vào lớp. */
export function parsePastedParentPhones(
  rawText: string,
  students: readonly Pick<ReportStudentRow, "id" | "full_name">[]
): Array<{ studentId: string; phone: string }> {
  const byNormName = new Map<string, string>();
  for (const st of students) {
    byNormName.set(stripVietnameseAccents(st.full_name), st.id);
  }

  const matched = new Map<string, string>();
  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const phoneMatch = /(0\d[\d\s.-]{7,13}\d)/.exec(trimmed);
    if (!phoneMatch) continue;
    const phone = normalizeParentPhone(phoneMatch[1]);
    if (!phone) continue;

    const namePart = trimmed
      .slice(0, phoneMatch.index)
      .replace(/^\d+[.)\s-]+/, "")
      .replace(/[\s\-–—|,;:]+$/, "")
      .trim();
    if (!namePart) continue;

    const studentId = byNormName.get(stripVietnameseAccents(namePart));
    if (studentId) {
      matched.set(studentId, phone);
    }
  }

  return Array.from(matched.entries()).map(([studentId, phone]) => ({
    studentId,
    phone,
  }));
}

/** Chuẩn hóa họ tên tiếng Việt để đối chiếu bài thi Online/Game Live với danh sách lớp. */
export function normalizeVietnamesePersonName(raw: string): string {
  return raw
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function classNameMatchesStudentClass(
  submissionClassName: string | null,
  targetClassName: string
): boolean {
  const sub = (submissionClassName ?? "").trim().toLowerCase();
  if (!sub) return true; // Nếu học sinh không chọn lớp khi thi vẫn khớp theo tên
  const cls = targetClassName.trim().toLowerCase();
  if (!cls) return true;
  return (
    sub === cls ||
    sub.startsWith(`${cls} `) ||
    sub.startsWith(`${cls}-`) ||
    sub.startsWith(`${cls} -`) ||
    sub.includes(cls)
  );
}

/**
 * Tổng hợp đầy đủ dữ liệu Phiếu nhận xét cho từng học sinh trong lớp:
 * - Tách riêng nhật ký sao thi đua thật (points != 0) và lời nhận xét đã lưu (points = 0).
 * - Đối chiếu điểm thi Online & Game Live khớp tên học sinh.
 */
export function buildClassStudentReports(params: {
  className: string;
  students: readonly ReportStudentRow[];
  behaviorLogs: readonly ReportBehaviorLogRow[];
  submissions: readonly ReportSubmissionRow[];
}): StudentReportBundle[] {
  const logsByStudent = new Map<string, ReportBehaviorLogRow[]>();
  const paperScoreLogsByStudent = new Map<string, ReportBehaviorLogRow[]>();
  const parentPhoneByStudent = new Map<string, string>();
  const savedCommentByStudent = new Map<
    string,
    { text: string; createdAt: string }
  >();

  // Duyệt theo thứ tự mới nhất trước (nếu đầu vào chưa sắp xếp, so sánh created_at)
  const sortedLogs = [...params.behaviorLogs].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );

  for (const log of sortedLogs) {
    if (isParentCommentLog(log)) {
      if (!savedCommentByStudent.has(log.student_id)) {
        const text = decodeParentCommentReason(log.reason);
        if (text) {
          savedCommentByStudent.set(log.student_id, {
            text,
            createdAt: log.created_at,
          });
        }
      }
      continue;
    }

    if (isParentPhoneLog(log)) {
      if (!parentPhoneByStudent.has(log.student_id)) {
        parentPhoneByStudent.set(
          log.student_id,
          decodeParentPhoneReason(log.reason)
        );
      }
      continue;
    }

    if (isPaperScoreLog(log)) {
      const pList = paperScoreLogsByStudent.get(log.student_id) ?? [];
      pList.push(log);
      paperScoreLogsByStudent.set(log.student_id, pList);
      continue;
    }

    if (Number(log.points) === 0) continue;

    const list = logsByStudent.get(log.student_id) ?? [];
    list.push(log);
    logsByStudent.set(log.student_id, list);
  }

  // Chỉ lấy điểm từ bài Thi Online (online_homework) — không gộp điểm trò chơi Game Live
  const onlineSubmissionsOnly = params.submissions
    .filter((s) => s.mode === "online_homework")
    .sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at));

  return params.students.map((student) => {
    const stLogs = logsByStudent.get(student.id) ?? [];
    let positiveCount = 0;
    let positiveStars = 0;
    let negativeCount = 0;
    let negativeStars = 0;
    const posReasons: string[] = [];
    const negReasons: string[] = [];

    for (const log of stLogs) {
      const pts = Number(log.points) || 0;
      if (pts > 0) {
        positiveCount += 1;
        positiveStars += pts;
        if (posReasons.length < 4 && !posReasons.includes(log.reason)) {
          posReasons.push(log.reason);
        }
      } else if (pts < 0) {
        negativeCount += 1;
        negativeStars += Math.abs(pts);
        if (negReasons.length < 4 && !negReasons.includes(log.reason)) {
          negReasons.push(log.reason);
        }
      }
    }

    const normalizedTarget = normalizeVietnamesePersonName(student.full_name);
    const matchedOnlineSubs = onlineSubmissionsOnly.filter(
      (sub) =>
        normalizeVietnamesePersonName(sub.student_name) === normalizedTarget &&
        classNameMatchesStudentClass(sub.class_name, params.className)
    );

    const paperEntries = (paperScoreLogsByStudent.get(student.id) ?? [])
      .map((log) =>
        decodePaperScoreLog(log, student.full_name, params.className)
      )
      .filter((item): item is ReportSubmissionRow => item !== null);

    const combinedExamResults = [...matchedOnlineSubs, ...paperEntries].sort(
      (a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at)
    );

    const scores = combinedExamResults.map((s) => Number(s.score) || 0);
    const averageScore =
      scores.length > 0
        ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) /
          100
        : null;
    const highestScore =
      scores.length > 0 ? Math.round(Math.max(...scores) * 100) / 100 : null;
    const lowestScore =
      scores.length > 0 ? Math.round(Math.min(...scores) * 100) / 100 : null;

    const saved = savedCommentByStudent.get(student.id);

    return {
      student,
      behavior: {
        totalStars: Number(student.total_stars) || 0,
        positiveCount,
        positiveStars,
        negativeCount,
        negativeStars,
        recentPositiveReasons: posReasons,
        recentNegativeReasons: negReasons,
        recentLogs: stLogs.slice(0, 12),
      },
      exams: {
        count: combinedExamResults.length,
        averageScore,
        highestScore,
        lowestScore,
        recentSubmissions: combinedExamResults.slice(0, 12),
      },
      savedComment: saved?.text ?? "",
      savedCommentAt: saved?.createdAt ?? null,
      parentPhone: parentPhoneByStudent.get(student.id) ?? "",
      lookupPin: deriveStudentLookupPin(student.parent_share_code, student.id),
    };
  });
}

/**
 * Sinh mẫu lời nhận xét cá nhân hóa bằng code thuần (0đ AI) dựa trên sao thi đua & điểm thi thật của học sinh.
 */
export function buildRuleBasedStudentComment(params: {
  bundle: StudentReportBundle;
  className: string;
  tone?: CommentTone;
}): string {
  const { bundle, className, tone = "than_thien" } = params;
  const name = bundle.student.full_name.trim();
  const { behavior, exams } = bundle;

  const opener =
    tone === "trang_trong"
      ? `Kính gửi Quý Phụ huynh em ${name} (Lớp ${className}).`
      : tone === "khich_le"
        ? `Thầy/Cô gửi lời khen và động viên tới em ${name} (Lớp ${className}) cùng gia đình!`
        : `Chào Quý Phụ huynh của em ${name} (Lớp ${className}), thầy/cô xin gửi tình hình học tập gần đây của em:`;

  // Nhận xét phần học tập / điểm kiểm tra
  let academicPart = "";
  if (exams.count > 0 && exams.averageScore !== null) {
    const avgText = exams.averageScore.toFixed(2).replace(".", ",");
    if (exams.averageScore >= 8) {
      academicPart = `Về học tập, em đạt kết quả rất tốt qua ${exams.count} bài kiểm tra với điểm trung bình ${avgText}/10, nắm chắc kiến thức cơ bản và vận dụng linh hoạt.`;
    } else if (exams.averageScore >= 6.5) {
      academicPart = `Về học tập, em hoàn thành khá tốt ${exams.count} bài kiểm tra (điểm trung bình ${avgText}/10), cần cẩn thận thêm ở các câu vận dụng để bứt phá lên mức giỏi.`;
    } else if (exams.averageScore >= 5) {
      academicPart = `Về học tập, em đã hoàn thành ${exams.count} bài kiểm tra với điểm trung bình ${avgText}/10; em cần ôn kỹ lại lý thuyết nền tảng và luyện thêm bài tập ở nhà.`;
    } else {
      academicPart = `Về học tập, điểm trung bình qua ${exams.count} bài kiểm tra hiện đạt ${avgText}/10 — gia đình rất nên đồng hành nhắc em ôn tập lại kiến thức cơ bản hàng tối cùng thầy/cô.`;
    }
  } else {
    academicPart =
      "Trong giai đoạn này em tham gia học tập đều đặn trên lớp cùng các bạn.";
  }

  // Nhận xét phần nề nếp / sao thi đua
  let behaviorPart = "";
  if (behavior.totalStars >= 5) {
    const highlight =
      behavior.recentPositiveReasons.length > 0
        ? ` (nổi bật: ${behavior.recentPositiveReasons.slice(0, 2).join(", ").toLowerCase()})`
        : "";
    behaviorPart = `Về nề nếp & thi đua, em rất tích cực, hiện đạt ${behavior.totalStars} sao khen thưởng${highlight}.`;
  } else if (behavior.totalStars > 0) {
    behaviorPart = `Về thi đua, em có tinh thần cố gắng và đang tích lũy được ${behavior.totalStars} sao tích cực.`;
  } else if (behavior.negativeCount > 0) {
    const issue =
      behavior.recentNegativeReasons.length > 0
        ? ` (${behavior.recentNegativeReasons.slice(0, 2).join(", ").toLowerCase()})`
        : "";
    behaviorPart = `Về nề nếp, thầy/cô có ${behavior.negativeCount} lần nhắc nhở${issue}; mong gia đình phối hợp đôn đốc để em tiến bộ hơn trong tuần tới.`;
  } else {
    behaviorPart =
      "Về nề nếp, em ngoan, chấp hành tốt nội quy lớp và nên mạnh dạn giơ tay phát biểu nhiều hơn.";
  }

  const closer =
    tone === "trang_trong"
      ? "Rất mong tiếp tục nhận được sự phối hợp chặt chẽ từ Quý Phụ huynh."
      : "Cảm ơn Quý Phụ huynh đã luôn đồng hành cùng em và nhà trường!";

  return `${opener} ${academicPart} ${behaviorPart} ${closer}`;
}

/**
 * Tạo tin nhắn định dạng đẹp sẵn sàng dán trực tiếp vào Zalo gửi Phụ huynh.
 */
export function buildZaloParentMessage(params: {
  bundle: StudentReportBundle;
  className: string;
  teacherName: string;
  schoolName: string;
  comment: string;
  shareUrl?: string | null;
}): string {
  const { bundle, className, teacherName, schoolName, comment, shareUrl } =
    params;
  const lines: string[] = [];

  lines.push(`📋 PHIẾU NHẬN XÉT HỌC TẬP — LỚP ${className.toUpperCase()}`);
  if (schoolName.trim()) {
    lines.push(`🏫 ${schoolName.trim()}`);
  }
  lines.push(
    `👤 Học sinh: ${bundle.student.full_name}${bundle.student.team_name ? ` (${bundle.student.team_name})` : ""}`
  );
  lines.push(`⭐ Điểm sao thi đua: ${bundle.behavior.totalStars} sao`);
  if (bundle.exams.count > 0 && bundle.exams.averageScore !== null) {
    lines.push(
      `📝 Điểm kiểm tra TB: ${bundle.exams.averageScore.toFixed(2).replace(".", ",")}/10 (${bundle.exams.count} bài)`
    );
  }
  lines.push("");
  lines.push("💬 Nhận xét của giáo viên:");
  lines.push(
    comment.trim() ||
      buildRuleBasedStudentComment({ bundle, className, tone: "than_thien" })
  );

  if (shareUrl) {
    lines.push("");
    lines.push(`🔗 Xem phiếu chi tiết trực tuyến: ${shareUrl}`);
  }

  if (teacherName.trim()) {
    lines.push("");
    lines.push(`Trân trọng, GV ${teacherName.trim()}.`);
  }

  return lines.join("\n");
}

