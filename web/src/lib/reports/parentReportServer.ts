import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasProAccess, resolveUserRole } from "@/lib/auth/permissions";
import {
  PARENT_COMMENT_PREFIX,
  PARENT_PHONE_PREFIX,
  buildClassStudentReports,
  encodeParentCommentReason,
  encodeParentPhoneReason,
  normalizeParentPhone,
  type ReportBehaviorLogRow,
  type ReportStudentRow,
  type ReportSubmissionRow,
  type StudentReportBundle,
} from "@/lib/reports/parentReport";

export interface ReportClassRow {
  id: string;
  name: string;
  grade: string | null;
  school_year: string | null;
}

export async function ensureStudentParentShareCode(
  client: SupabaseClient,
  studentId: string,
  userId: string,
  existingCode: string | null | undefined
): Promise<string> {
  const clean = (existingCode ?? "").trim();
  if (clean) return clean;

  for (let attempt = 0; attempt < 4; attempt++) {
    const candidate = crypto.randomBytes(6).toString("hex");
    const { data, error } = await client
      .from("students")
      .update({ parent_share_code: candidate })
      .eq("id", studentId)
      .eq("user_id", userId)
      .select("parent_share_code")
      .maybeSingle();

    if (!error && data?.parent_share_code) {
      return String(data.parent_share_code);
    }
  }

  return "";
}

/**
 * Lưu (hoặc xóa nếu rỗng) lời nhận xét phụ huynh của giáo viên cho 1 học sinh vào behavior_logs (points = 0).
 */
export async function saveStudentParentComment(params: {
  supabase: SupabaseClient;
  userId: string;
  studentId: string;
  comment: string;
}): Promise<{ comment: string; updatedAt: string | null }> {
  const { supabase, userId, studentId, comment } = params;
  const trimmed = comment.trim().slice(0, 1450);

  // Xóa bản nhận xét cũ của học sinh này (nếu có) để luôn giữ duy nhất 1 bản mới nhất
  await supabase
    .from("behavior_logs")
    .delete()
    .eq("student_id", studentId)
    .eq("user_id", userId)
    .eq("points", 0)
    .like("reason", `${PARENT_COMMENT_PREFIX}%`);

  if (!trimmed) {
    return { comment: "", updatedAt: null };
  }

  const { data, error } = await supabase
    .from("behavior_logs")
    .insert({
      student_id: studentId,
      user_id: userId,
      points: 0,
      reason: encodeParentCommentReason(trimmed),
    })
    .select("created_at")
    .single();

  if (error) {
    throw new Error("Không thể lưu lời nhận xét: " + error.message);
  }

  return {
    comment: trimmed,
    updatedAt: data?.created_at ? String(data.created_at) : new Date().toISOString(),
  };
}

/**
 * Tải bài nộp Thi Online (CHỈ lấy mode = 'online_homework', không trộn điểm Game Live) thuộc giáo viên.
 */
async function fetchTeacherSubmissions(
  client: SupabaseClient,
  userId: string
): Promise<ReportSubmissionRow[]> {
  const [{ data: examsData }, { data: sessionsData }] = await Promise.all([
    client.from("exams").select("id, title, subject").eq("user_id", userId),
    client
      .from("game_sessions")
      .select("id, exam_id, mode")
      .eq("user_id", userId)
      .eq("mode", "online_homework"),
  ]);

  const examMap = new Map<
    string,
    { title: string; subject: string | null }
  >();
  for (const ex of (examsData as Array<{
    id: string;
    title: string;
    subject: string | null;
  }> | null) ?? []) {
    examMap.set(ex.id, { title: ex.title, subject: ex.subject });
  }

  const sessions =
    (sessionsData as Array<{
      id: string;
      exam_id: string;
      mode: string;
    }> | null) ?? [];
  if (sessions.length === 0) return [];

  const sessionMap = new Map(sessions.map((s) => [s.id, s]));
  const sessionIds = sessions.map((s) => s.id);

  const { data: subRows } = await client
    .from("student_submissions")
    .select("id, session_id, student_name, class_name, score, submitted_at")
    .in("session_id", sessionIds)
    .order("submitted_at", { ascending: false })
    .limit(500);

  return ((subRows as Array<Record<string, unknown>> | null) ?? []).map((row) => {
    const sess = sessionMap.get(String(row.session_id));
    const exam = sess ? examMap.get(sess.exam_id) : undefined;
    return {
      id: String(row.id),
      exam_id: sess?.exam_id ?? "",
      exam_title: exam?.title ?? "Bài kiểm tra",
      exam_subject: exam?.subject ?? null,
      mode: sess?.mode ?? "online_homework",
      student_name: String(row.student_name ?? ""),
      class_name: row.class_name ? String(row.class_name) : null,
      score: Number(row.score) || 0,
      submitted_at: String(row.submitted_at ?? ""),
    };
  });
}

/**
 * Tải trọn gói dữ liệu Phiếu nhận xét của 1 lớp học cho trang /reports.
 */
export async function loadClassReportsForTeacher(
  supabase: SupabaseClient,
  userId: string,
  cls: ReportClassRow
): Promise<StudentReportBundle[]> {
  const [{ data: studentRows }, submissions] = await Promise.all([
    supabase
      .from("students")
      .select(
        "id, class_id, order_no, full_name, team_name, parent_share_code, total_stars"
      )
      .eq("class_id", cls.id)
      .eq("user_id", userId)
      .order("order_no", { ascending: true })
      .order("full_name", { ascending: true }),
    fetchTeacherSubmissions(supabase, userId),
  ]);

  const students = (studentRows as ReportStudentRow[] | null) ?? [];
  if (students.length === 0) return [];

  // Đảm bảo học sinh nào chưa có parent_share_code thì tự cấp mã gọn
  const ensuredStudents = await Promise.all(
    students.map(async (st) => {
      if (st.parent_share_code?.trim()) return st;
      const code = await ensureStudentParentShareCode(
        supabase,
        st.id,
        userId,
        st.parent_share_code
      );
      return { ...st, parent_share_code: code || st.parent_share_code };
    })
  );

  const studentIds = ensuredStudents.map((s) => s.id);
  const { data: logRows } = await supabase
    .from("behavior_logs")
    .select("id, student_id, points, reason, created_at")
    .eq("user_id", userId)
    .in("student_id", studentIds)
    .order("created_at", { ascending: false })
    .limit(500);

  return buildClassStudentReports({
    className: cls.name,
    students: ensuredStudents,
    behaviorLogs: (logRows as ReportBehaviorLogRow[] | null) ?? [],
    submissions,
  });
}

/**
 * Tải phiếu báo cáo công khai cho Phụ huynh mở trực tiếp từ Zalo (/parent/[shareCode]).
 */
export async function loadPublicParentReport(
  admin: SupabaseClient,
  shareCode: string
): Promise<
  | { status: "not_found" }
  | { status: "locked"; schoolName: string; teacherName: string }
  | {
      status: "ok";
      classInfo: ReportClassRow;
      teacherName: string;
      schoolName: string;
      bundle: StudentReportBundle;
    }
> {
  const { data: studentRow } = await admin
    .from("students")
    .select(
      "id, class_id, user_id, order_no, full_name, team_name, parent_share_code, total_stars"
    )
    .eq("parent_share_code", shareCode)
    .maybeSingle();

  if (!studentRow) {
    return { status: "not_found" };
  }

  const typedStudent = studentRow as ReportStudentRow & { user_id: string };

  const [
    { data: profileData },
    authUserRes,
    { data: classData },
    { data: logRows },
    submissions,
  ] = await Promise.all([
    admin
      .from("profiles")
      .select("*")
      .eq("id", typedStudent.user_id)
      .maybeSingle(),
    admin.auth.admin.getUserById(typedStudent.user_id).catch(() => ({
      data: { user: null },
    })),
    admin
      .from("classes")
      .select("id, name, grade, school_year")
      .eq("id", typedStudent.class_id)
      .maybeSingle(),
    admin
      .from("behavior_logs")
      .select("id, student_id, points, reason, created_at")
      .eq("student_id", typedStudent.id)
      .eq("user_id", typedStudent.user_id)
      .order("created_at", { ascending: false })
      .limit(100),
    fetchTeacherSubmissions(admin, typedStudent.user_id),
  ]);

  const profile = profileData as {
    full_name?: string | null;
    school_name?: string | null;
    role?: string | null;
    plan?: "free" | "pro" | null;
  } | null;

  const teacherName = profile?.full_name?.trim() ?? "";
  const schoolName = profile?.school_name?.trim() ?? "";

  // Quy tắc Freemium: Khóa link báo cáo phụ huynh với tài khoản gói Miễn phí (hỗ trợ cả role trong profiles lẫn app_metadata)
  const role = resolveUserRole(
    profile?.role,
    authUserRes?.data?.user?.app_metadata ?? null
  );
  const plan = profile?.plan ?? "free";
  if (!hasProAccess({ role, plan })) {
    return { status: "locked", schoolName, teacherName };
  }

  const classInfo: ReportClassRow = (classData as ReportClassRow | null) ?? {
    id: typedStudent.class_id,
    name: "",
    grade: null,
    school_year: null,
  };

  const bundles = buildClassStudentReports({
    className: classInfo.name,
    students: [typedStudent],
    behaviorLogs: (logRows as ReportBehaviorLogRow[] | null) ?? [],
    submissions,
  });

  return {
    status: "ok",
    classInfo,
    teacherName,
    schoolName,
    bundle: bundles[0],
  };
}

/**
 * Lưu hàng loạt SĐT phụ huynh của lớp vào behavior_logs (points = 0, tiền tố [SDT_PH], 0 SQL migration).
 */
export async function saveClassParentPhones(params: {
  supabase: SupabaseClient;
  userId: string;
  entries: ReadonlyArray<{ studentId: string; phone: string }>;
}): Promise<Record<string, string>> {
  const { supabase, userId, entries } = params;
  if (entries.length === 0) return {};

  const studentIds = entries.map((e) => e.studentId);
  await supabase
    .from("behavior_logs")
    .delete()
    .eq("user_id", userId)
    .in("student_id", studentIds)
    .eq("points", 0)
    .like("reason", `${PARENT_PHONE_PREFIX}%`);

  const toInsert: Array<{
    student_id: string;
    user_id: string;
    points: number;
    reason: string;
  }> = [];
  const resultMap: Record<string, string> = {};

  for (const entry of entries) {
    const cleanPhone = normalizeParentPhone(entry.phone);
    resultMap[entry.studentId] = cleanPhone;
    if (cleanPhone) {
      toInsert.push({
        student_id: entry.studentId,
        user_id: userId,
        points: 0,
        reason: encodeParentPhoneReason(cleanPhone),
      });
    }
  }

  if (toInsert.length > 0) {
    const { error } = await supabase.from("behavior_logs").insert(toInsert);
    if (error) {
      throw new Error("Không thể lưu danh sách SĐT phụ huynh: " + error.message);
    }
  }

  return resultMap;
}

/**
 * Tải thông tin công khai tối thiểu của 1 lớp cho trang /tra-cuu/[classId]
 * (CHỈ trả tên trường, tên lớp, tên giáo viên — TUYỆT ĐỐI KHÔNG lộ danh sách học sinh hay điểm).
 */
export async function loadPublicClassLookupMeta(
  admin: SupabaseClient,
  classId: string
): Promise<
  | { status: "not_found" }
  | { status: "locked"; className: string; schoolName: string; teacherName: string }
  | {
      status: "ok";
      classInfo: ReportClassRow;
      schoolName: string;
      teacherName: string;
      hasPhoneNumbers: boolean;
    }
> {
  const { data: classData } = await admin
    .from("classes")
    .select("id, user_id, name, grade, school_year")
    .eq("id", classId)
    .maybeSingle();

  if (!classData) {
    return { status: "not_found" };
  }

  const typedClass = classData as ReportClassRow & { user_id: string };

  const [{ data: profileData }, authUserRes, { data: studentIdRows }] =
    await Promise.all([
      admin
        .from("profiles")
        .select("*")
        .eq("id", typedClass.user_id)
        .maybeSingle(),
      admin.auth.admin.getUserById(typedClass.user_id).catch(() => ({
        data: { user: null },
      })),
      admin
        .from("students")
        .select("id")
        .eq("class_id", typedClass.id)
        .eq("user_id", typedClass.user_id),
    ]);

  const profile = profileData as {
    full_name?: string | null;
    school_name?: string | null;
    role?: string | null;
    plan?: "free" | "pro" | null;
  } | null;

  const teacherName = profile?.full_name?.trim() ?? "";
  const schoolName = profile?.school_name?.trim() ?? "";
  const role = resolveUserRole(
    profile?.role,
    authUserRes?.data?.user?.app_metadata ?? null
  );
  const plan = profile?.plan ?? "free";

  if (!hasProAccess({ role, plan })) {
    return {
      status: "locked",
      className: typedClass.name,
      schoolName,
      teacherName,
    };
  }

  const sIds = ((studentIdRows as Array<{ id: string }> | null) ?? []).map(
    (r) => r.id
  );
  let hasPhoneNumbers = false;
  if (sIds.length > 0) {
    const { count } = await admin
      .from("behavior_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", typedClass.user_id)
      .in("student_id", sIds)
      .eq("points", 0)
      .like("reason", `${PARENT_PHONE_PREFIX}%`);
    hasPhoneNumbers = (count ?? 0) > 0;
  }

  return {
    status: "ok",
    classInfo: {
      id: typedClass.id,
      name: typedClass.name,
      grade: typedClass.grade,
      school_year: typedClass.school_year,
    },
    schoolName,
    teacherName,
    hasPhoneNumbers,
  };
}

