import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildHomeworkClassTeamOptions,
  type ClassWithTeamsInput,
  type HomeworkClassTeamOption,
  type HomeworkSubmissionRow,
} from "@/lib/exams/onlineHomework";
import { extractLinkedClassFromMatrixJson } from "@/lib/profile/teachingDefaults";

export interface HomeworkExamCoreRow {
  id: string;
  user_id: string;
  title: string;
  subject: string | null;
  grade: string | null;
  standard_type: string;
  duration_minutes: number;
  matrix_json: unknown;
  share_code: string | null;
  is_online_open: boolean;
}

export interface HomeworkSessionRow {
  id: string;
  exam_id: string;
  user_id: string;
  pin_code: string;
  mode: string;
  status: string;
  created_at: string;
}

export function generateShareCode(): string {
  return crypto.randomBytes(4).toString("hex");
}

/**
 * Bảo đảm đề thi luôn có mã share_code duy nhất để mở link /test/[shareCode].
 */
export async function ensureExamShareCode(
  admin: SupabaseClient,
  exam: Pick<HomeworkExamCoreRow, "id" | "share_code">
): Promise<string> {
  const existing = (exam.share_code ?? "").trim();
  if (existing) return existing;

  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateShareCode();
    const { data, error } = await admin
      .from("exams")
      .update({ share_code: candidate })
      .eq("id", exam.id)
      .select("share_code")
      .maybeSingle();

    if (!error && data?.share_code) {
      return String(data.share_code);
    }
  }

  throw new Error("Không thể khởi tạo mã chia sẻ cho đề thi.");
}

/**
 * Tìm phiên game_sessions với mode = 'online_homework' của đề thi (nếu có).
 */
export async function findHomeworkSession(
  client: SupabaseClient,
  examId: string
): Promise<HomeworkSessionRow | null> {
  const { data } = await client
    .from("game_sessions")
    .select("id, exam_id, user_id, pin_code, mode, status, created_at")
    .eq("exam_id", examId)
    .eq("mode", "online_homework")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return (data as HomeworkSessionRow | null) ?? null;
}

/**
 * Tìm hoặc tạo mới phiên online_homework để gắn student_submissions (không cần migration SQL).
 */
export async function getOrCreateHomeworkSession(
  admin: SupabaseClient,
  exam: Pick<HomeworkExamCoreRow, "id" | "user_id" | "share_code">
): Promise<{ session: HomeworkSessionRow; shareCode: string }> {
  const shareCode = await ensureExamShareCode(admin, exam);
  const existing = await findHomeworkSession(admin, exam.id);
  if (existing) {
    return { session: existing, shareCode };
  }

  const candidatePins = [
    `HW-${shareCode}`,
    `HW-${exam.id.slice(0, 8)}`,
    `HW-${generateShareCode()}`,
  ];

  for (const pinCode of candidatePins) {
    const { data, error } = await admin
      .from("game_sessions")
      .insert({
        exam_id: exam.id,
        user_id: exam.user_id,
        pin_code: pinCode,
        mode: "online_homework",
        status: "playing",
      })
      .select("id, exam_id, user_id, pin_code, mode, status, created_at")
      .single();

    if (!error && data) {
      return { session: data as HomeworkSessionRow, shareCode };
    }

    // Trường hợp race-condition vừa có request song song tạo trước
    const retryFind = await findHomeworkSession(admin, exam.id);
    if (retryFind) {
      return { session: retryFind, shareCode };
    }
  }

  throw new Error("Không thể khởi tạo phiên lưu bài thi Online.");
}

/**
 * Lấy danh sách bài nộp của phiên online_homework (mới nhất ở trên).
 */
export async function fetchHomeworkSubmissions(
  client: SupabaseClient,
  sessionId: string
): Promise<HomeworkSubmissionRow[]> {
  const { data } = await client
    .from("student_submissions")
    .select("id, student_name, class_name, score, answers_json, submitted_at")
    .eq("session_id", sessionId)
    .order("submitted_at", { ascending: false });

  return ((data as Record<string, unknown>[] | null) ?? []).map((row) => ({
    id: String(row.id),
    student_name: String(row.student_name ?? ""),
    class_name: row.class_name ? String(row.class_name) : null,
    score: Number(row.score) || 0,
    answers_json: row.answers_json,
    submitted_at: String(row.submitted_at ?? ""),
  }));
}

/**
 * Tải danh sách Lớp & Tổ hiện có (KHÔNG trả tên học sinh hay thông tin cá nhân)
 * để hiển thị dropdown chọn Lớp / Tổ trên trang /test/[shareCode].
 */
export async function loadHomeworkClassTeamOptions(
  admin: SupabaseClient,
  exam: Pick<HomeworkExamCoreRow, "user_id" | "grade" | "matrix_json">
): Promise<{
  linkedClassName: string | null;
  options: HomeworkClassTeamOption[];
  defaultValue: string;
}> {
  const linked = extractLinkedClassFromMatrixJson(exam.matrix_json);

  const { data: classRows } = await admin
    .from("classes")
    .select("id, name, grade")
    .eq("user_id", exam.user_id)
    .order("name", { ascending: true });

  const classesList =
    (classRows as Array<{ id: string; name: string; grade: string | null }> | null) ??
    [];

  if (classesList.length === 0) {
    return buildHomeworkClassTeamOptions({
      linkedClass: linked,
      examGrade: exam.grade,
      classes: [],
    });
  }

  // Nếu đã có lớp gắn trực tiếp thì chỉ cần truy vấn tổ của lớp đó; ngược lại lấy tổ của các lớp thuộc giáo viên
  const matchedClass = linked
    ? classesList.find(
        (c) =>
          (linked.id && c.id === linked.id) ||
          (linked.name &&
            c.name.trim().toLowerCase() === linked.name.trim().toLowerCase())
      )
    : undefined;

  const targetClassIds = matchedClass
    ? [matchedClass.id]
    : classesList.map((c) => c.id);

  const { data: teamRows } = await admin
    .from("students")
    .select("class_id, team_name")
    .in("class_id", targetClassIds);

  const teamsByClassId = new Map<string, Set<string>>();
  for (const row of (teamRows as Array<{
    class_id: string;
    team_name: string | null;
  }> | null) ?? []) {
    const team = (row.team_name ?? "").trim();
    if (!team) continue;
    let set = teamsByClassId.get(row.class_id);
    if (!set) {
      set = new Set<string>();
      teamsByClassId.set(row.class_id, set);
    }
    set.add(team);
  }

  const classesInput: ClassWithTeamsInput[] = classesList.map((c) => ({
    id: c.id,
    name: c.name,
    grade: c.grade,
    teams: Array.from(teamsByClassId.get(c.id) ?? []),
  }));

  return buildHomeworkClassTeamOptions({
    linkedClass: linked,
    examGrade: exam.grade,
    classes: classesInput,
  });
}

