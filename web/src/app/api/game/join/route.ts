import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits, resolveUserRole } from "@/lib/auth/permissions";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  filterAutoGradableQuestions,
  normalizePinCode,
  splitSubmissionsByAdmission,
  type AdmissionStatus,
  type SubmissionAnswersBlob,
} from "@/lib/game/liveGame";

export async function POST(request: Request) {
  let body: {
    pinCode?: string;
    studentName?: string;
    className?: string;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const pinCode = normalizePinCode(String(body.pinCode ?? ""));
  const studentName = String(body.studentName ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 50);
  const className = String(body.className ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 30);

  if (pinCode.length !== 6) {
    return NextResponse.json(
      { error: "Vui lòng nhập đúng mã PIN gồm 6 chữ số." },
      { status: 400 }
    );
  }

  if (studentName.length < 2) {
    return NextResponse.json(
      { error: "Vui lòng nhập họ tên của bạn (tối thiểu 2 ký tự)." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const { data: sessionData, error: sessionErr } = await admin
    .from("game_sessions")
    .select("id, exam_id, user_id, pin_code, mode, status, current_question_index")
    .eq("pin_code", pinCode)
    .eq("mode", "live_qr")
    .maybeSingle();

  if (sessionErr || !sessionData) {
    return NextResponse.json(
      {
        error:
          "Không tìm thấy phòng Game với mã PIN này. Hãy kiểm tra lại trên Tivi.",
      },
      { status: 404 }
    );
  }

  if (sessionData.status === "finished") {
    return NextResponse.json(
      { error: "Phòng Game này đã kết thúc rồi." },
      { status: 400 }
    );
  }

  const [
    { data: hostProfile },
    { data: hostAuthData },
    { data: existingSubs },
    { data: examData },
    { data: questionRows },
  ] = await Promise.all([
    admin
      .from("profiles")
      .select("plan, role")
      .eq("id", sessionData.user_id)
      .maybeSingle(),
    admin.auth.admin.getUserById(sessionData.user_id),
    admin
      .from("student_submissions")
      .select("id, student_name, class_name, answers_json")
      .eq("session_id", sessionData.id),
    admin
      .from("exams")
      .select("id, title, subject, grade")
      .eq("id", sessionData.exam_id)
      .maybeSingle(),
    admin
      .from("exam_questions")
      .select("*")
      .eq("exam_id", sessionData.exam_id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const profileRow = hostProfile as {
    role?: "teacher" | "admin";
    plan?: "free" | "pro";
  } | null;
  const hostRole = resolveUserRole(
    profileRow?.role,
    hostAuthData?.user?.app_metadata
  );
  const limits = getPlanLimits({
    role: hostRole,
    plan: profileRow?.plan ?? "free",
  });

  const { approved, pending } = splitSubmissionsByAdmission(
    (existingSubs ?? []) as {
      id: string;
      student_name: string;
      class_name: string | null;
      answers_json: unknown;
    }[]
  );

  // Phòng đã bắt đầu -> tự động khóa, học sinh mới phải vào hàng chờ duyệt
  const isLocked = sessionData.status === "playing";
  const admissionStatus: AdmissionStatus = isLocked ? "pending" : "approved";

  if (!isLocked && approved.length >= limits.maxLivePlayers) {
    return NextResponse.json(
      {
        error: `Phòng Game đã đủ tối đa ${limits.maxLivePlayers} học sinh. Nhờ thầy cô nâng cấp gói Pro để mở tới 60 học sinh/phòng nhé!`,
      },
      { status: 403 }
    );
  }

  if (isLocked && pending.length >= 40) {
    return NextResponse.json(
      { error: "Hàng chờ duyệt hiện đang quá đông. Vui lòng thử lại sau." },
      { status: 429 }
    );
  }

  const playerToken = crypto.randomBytes(16).toString("hex");
  const initialBlob: SubmissionAnswersBlob = {
    _token: playerToken,
    admissionStatus,
    livePoints: 0,
    correctCount: 0,
    streak: 0,
    answers: {},
  };

  const { data: createdSub, error: subErr } = await admin
    .from("student_submissions")
    .insert({
      session_id: sessionData.id,
      student_name: studentName,
      class_name: className || null,
      score: 0,
      answers_json: initialBlob,
    })
    .select("id, student_name, class_name")
    .single();

  if (subErr || !createdSub) {
    return NextResponse.json(
      { error: "Không thể tham gia phòng Game lúc này. Vui lòng thử lại." },
      { status: 500 }
    );
  }

  const gradable = filterAutoGradableQuestions(
    ((questionRows as Record<string, unknown>[] | null) ?? []).map(
      normalizeQuestionRow
    )
  );

  return NextResponse.json(
    {
      sessionId: sessionData.id,
      pinCode: sessionData.pin_code,
      examTitle: examData?.title ?? "Phòng Game LớpHọcSố",
      status: sessionData.status,
      admissionStatus,
      totalQuestions: gradable.length,
      submissionId: createdSub.id,
      playerToken,
      studentName: createdSub.student_name,
      className: createdSub.class_name,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
