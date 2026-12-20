import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPlanLimits, resolveUserRole } from "@/lib/auth/permissions";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  filterAutoGradableQuestions,
  generateSixDigitPin,
} from "@/lib/game/liveGame";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  let examId = "";
  try {
    const body = (await request.json()) as { examId?: string };
    examId = String(body.examId ?? "").trim();
  } catch {
    examId = "";
  }

  if (!UUID_RE.test(examId)) {
    return NextResponse.json(
      { error: "Mã đề thi không hợp lệ." },
      { status: 400 }
    );
  }

  const [{ data: profileData }, { data: examData }, { data: questionRows }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("exams")
        .select("id, title")
        .eq("id", examId)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("exam_questions")
        .select("*")
        .eq("exam_id", examId)
        .eq("user_id", user.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

  if (!examData) {
    return NextResponse.json(
      { error: "Không tìm thấy hồ sơ đề thi này." },
      { status: 404 }
    );
  }

  const allQuestions = (
    (questionRows as Record<string, unknown>[] | null) ?? []
  ).map(normalizeQuestionRow);
  const gradable = filterAutoGradableQuestions(allQuestions);

  if (gradable.length === 0) {
    return NextResponse.json(
      {
        error:
          "Đề thi chưa có câu hỏi tự chấm nào (Trắc nghiệm A/B/C/D, Đúng/Sai 4 ý hoặc Trả lời ngắn). Vui lòng thêm câu hỏi trước khi mở phòng Game Live.",
      },
      { status: 400 }
    );
  }

  const profileRow = profileData as {
    role?: "teacher" | "admin";
    plan?: "free" | "pro";
  } | null;
  const limits = getPlanLimits({
    role: resolveUserRole(profileRow?.role, user.app_metadata),
    plan: profileRow?.plan ?? "free",
  });

  interface CreatedSessionRow {
    id: string;
    exam_id: string;
    pin_code: string;
    status: string;
    current_question_index: number;
    created_at: string;
  }

  // Thử sinh mã PIN 6 số duy nhất (tối đa 8 lần nếu tình cờ trùng)
  let createdSession: CreatedSessionRow | null = null;
  let lastErr: string | null = null;

  for (let attempt = 0; attempt < 8; attempt++) {
    const pinCode = generateSixDigitPin();
    const { data, error } = await supabase
      .from("game_sessions")
      .insert({
        exam_id: examId,
        user_id: user.id,
        pin_code: pinCode,
        mode: "live_qr",
        status: "waiting",
        current_question_index: 0,
      })
      .select("id, exam_id, pin_code, status, current_question_index, created_at")
      .single();

    if (!error && data) {
      createdSession = data as CreatedSessionRow;
      break;
    }
    lastErr = error?.message ?? "Lỗi tạo phòng Game";
    // Chỉ thử lại nếu lỗi trùng unique constraint pin_code
    if (error?.code !== "23505") break;
  }

  if (!createdSession) {
    return NextResponse.json(
      { error: `Không thể tạo phòng Game Live: ${lastErr}` },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      session: createdSession,
      maxPlayers: limits.maxLivePlayers,
      totalGradableQuestions: gradable.length,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

