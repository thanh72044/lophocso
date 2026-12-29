import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasProAccess, resolveUserRole } from "@/lib/auth/permissions";
import {
  buildClassStudentReports,
  verifyParentLookupMatch,
  type ReportBehaviorLogRow,
  type ReportStudentRow,
  type ReportSubmissionRow,
} from "@/lib/reports/parentReport";
import type { ReportClassRow } from "@/lib/reports/parentReportServer";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Giới hạn chống đoán mò mật khẩu theo IP + mã lớp (tối đa 10 lần sai / 10 phút)
const FAILED_ATTEMPTS = new Map<string, { count: number; resetAt: number }>();
const MAX_FAILED_ATTEMPTS = 10;
const WINDOW_MS = 10 * 60 * 1000;

function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for") ?? "";
  const first = fwd.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip")?.trim() || "unknown";
}

function isRateLimited(key: string, nowMs: number): boolean {
  const entry = FAILED_ATTEMPTS.get(key);
  if (!entry) return false;
  if (nowMs > entry.resetAt) {
    FAILED_ATTEMPTS.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailure(key: string, nowMs: number): void {
  const entry = FAILED_ATTEMPTS.get(key);
  if (!entry || nowMs > entry.resetAt) {
    FAILED_ATTEMPTS.set(key, { count: 1, resetAt: nowMs + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      classId?: string;
      studentName?: string;
      secret?: string;
    };

    const classId = typeof body.classId === "string" ? body.classId.trim() : "";
    const studentName =
      typeof body.studentName === "string" ? body.studentName.trim() : "";
    const secret = typeof body.secret === "string" ? body.secret.trim() : "";

    if (!UUID_RE.test(classId)) {
      return NextResponse.json(
        { error: "Đường link tra cứu lớp học không hợp lệ." },
        { status: 400 }
      );
    }
    if (studentName.length < 2 || secret.length < 4) {
      return NextResponse.json(
        {
          error:
            "Quý phụ huynh vui lòng nhập đầy đủ Họ và tên con cùng SĐT phụ huynh (tối thiểu 4 số cuối) hoặc Mã PIN 6 ký tự.",
        },
        { status: 400 }
      );
    }

    const nowMs = Date.now();
    const rateKey = `${getClientIp(request)}:${classId}`;
    if (isRateLimited(rateKey, nowMs)) {
      return NextResponse.json(
        {
          error:
            "Bạn đã nhập sai quá nhiều lần. Vui lòng chờ khoảng 10 phút rồi thử lại hoặc liên hệ trực tiếp giáo viên.",
        },
        { status: 429 }
      );
    }

    const admin = createAdminClient();
    const { data: classData } = await admin
      .from("classes")
      .select("id, user_id, name, grade, school_year")
      .eq("id", classId)
      .maybeSingle();

    if (!classData) {
      return NextResponse.json(
        { error: "Không tìm thấy lớp học này." },
        { status: 404 }
      );
    }

    const typedClass = classData as ReportClassRow & { user_id: string };

    const [{ data: profileData }, authUserRes, { data: studentRows }] =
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
          .select(
            "id, class_id, order_no, full_name, team_name, parent_share_code, total_stars"
          )
          .eq("class_id", typedClass.id)
          .eq("user_id", typedClass.user_id),
      ]);

    const profile = profileData as {
      full_name?: string | null;
      school_name?: string | null;
      role?: string | null;
      plan?: "free" | "pro" | null;
    } | null;

    const role = resolveUserRole(
      profile?.role,
      authUserRes?.data?.user?.app_metadata ?? null
    );
    const plan = profile?.plan ?? "free";

    if (!hasProAccess({ role, plan })) {
      return NextResponse.json(
        {
          error:
            "Cổng tra cứu phiếu điện tử hiện đang tạm khóa theo gói tài khoản của giáo viên.",
        },
        { status: 403 }
      );
    }

    const students = (studentRows as ReportStudentRow[] | null) ?? [];
    if (students.length === 0) {
      recordFailure(rateKey, nowMs);
      return NextResponse.json(
        {
          error:
            "Thông tin chưa khớp. Quý phụ huynh vui lòng kiểm tra lại Họ tên con và SĐT phụ huynh (hoặc Mã PIN 6 ký tự).",
        },
        { status: 401 }
      );
    }

    const studentIds = students.map((s) => s.id);
    const [{ data: logRows }, { data: examsData }, { data: sessionsData }] =
      await Promise.all([
        admin
          .from("behavior_logs")
          .select("id, student_id, points, reason, created_at")
          .eq("user_id", typedClass.user_id)
          .in("student_id", studentIds)
          .order("created_at", { ascending: false })
          .limit(600),
        admin
          .from("exams")
          .select("id, title, subject")
          .eq("user_id", typedClass.user_id),
        admin
          .from("game_sessions")
          .select("id, exam_id, mode")
          .eq("user_id", typedClass.user_id)
          .eq("mode", "online_homework"),
      ]);

    const examMap = new Map(
      (
        (examsData as Array<{
          id: string;
          title: string;
          subject: string | null;
        }> | null) ?? []
      ).map((e) => [e.id, e])
    );
    const sessions =
      (sessionsData as Array<{
        id: string;
        exam_id: string;
        mode: string;
      }> | null) ?? [];
    const sessionMap = new Map(sessions.map((s) => [s.id, s]));

    let submissions: ReportSubmissionRow[] = [];
    if (sessions.length > 0) {
      const { data: subRows } = await admin
        .from("student_submissions")
        .select("id, session_id, student_name, class_name, score, submitted_at")
        .in(
          "session_id",
          sessions.map((s) => s.id)
        )
        .order("submitted_at", { ascending: false })
        .limit(500);

      submissions = (
        (subRows as Array<Record<string, unknown>> | null) ?? []
      ).map((row) => {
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

    const allBundles = buildClassStudentReports({
      className: typedClass.name,
      students,
      behaviorLogs: (logRows as ReportBehaviorLogRow[] | null) ?? [],
      submissions,
    });

    // Đối chiếu 2 yếu tố: phải khớp ĐỒNG THỜI Họ tên con + (SĐT phụ huynh HOẶC Mã PIN 6 ký tự)
    const matched = allBundles.find((b) =>
      verifyParentLookupMatch({
        inputName: studentName,
        inputSecret: secret,
        studentName: b.student.full_name,
        parentPhone: b.parentPhone,
        lookupPin: b.lookupPin,
      })
    );

    if (!matched) {
      recordFailure(rateKey, nowMs);
      return NextResponse.json(
        {
          error:
            "Thông tin chưa khớp. Quý phụ huynh vui lòng kiểm tra lại Họ tên con và SĐT phụ huynh (hoặc Mã PIN 6 ký tự do thầy/cô cấp).",
        },
        { status: 401 }
      );
    }

    // Xóa bộ đếm sai khi tra cứu thành công & trả về DUY NHẤT phiếu của đúng em đó (ẩn SĐT/PIN/share_code)
    FAILED_ATTEMPTS.delete(rateKey);

    return NextResponse.json(
      {
        classInfo: {
          id: typedClass.id,
          name: typedClass.name,
          grade: typedClass.grade,
          school_year: typedClass.school_year,
        },
        schoolName: profile?.school_name?.trim() ?? "",
        teacherName: profile?.full_name?.trim() ?? "",
        report: {
          studentName: matched.student.full_name,
          teamName: matched.student.team_name,
          behavior: matched.behavior,
          exams: matched.exams,
          savedComment: matched.savedComment,
          savedCommentAt: matched.savedCommentAt,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("POST /api/parent/lookup error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi tra cứu phiếu nhận xét." },
      { status: 500 }
    );
  }
}

