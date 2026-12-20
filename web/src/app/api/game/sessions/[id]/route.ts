import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  computeQuestionResponseStats,
  filterAutoGradableQuestions,
  rankLiveLeaderboard,
  type LiveGameStatus,
} from "@/lib/game/liveGame";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Phiên đăng nhập đã hết hạn." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json(
      { error: "Mã phòng không hợp lệ." },
      { status: 400 }
    );
  }

  const { data: sessionData } = await supabase
    .from("game_sessions")
    .select("id, exam_id, pin_code, status, current_question_index, created_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!sessionData) {
    return NextResponse.json(
      { error: "Không tìm thấy phòng Game Live này." },
      { status: 404 }
    );
  }

  const [{ data: submissions }, { data: questionRows }] = await Promise.all([
    supabase
      .from("student_submissions")
      .select("id, student_name, class_name, score, answers_json, submitted_at")
      .eq("session_id", id)
      .order("submitted_at", { ascending: true }),
    supabase
      .from("exam_questions")
      .select("*")
      .eq("exam_id", sessionData.exam_id)
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const rawSubs = (submissions ?? []) as {
    id: string;
    student_name: string;
    class_name: string | null;
    score: number;
    answers_json: unknown;
  }[];

  const gradable = filterAutoGradableQuestions(
    ((questionRows as Record<string, unknown>[] | null) ?? []).map(
      normalizeQuestionRow
    )
  );
  const currentQ = gradable[sessionData.current_question_index] ?? null;

  const leaderboard = rankLiveLeaderboard(rawSubs);
  const responseStats = currentQ
    ? computeQuestionResponseStats(rawSubs, currentQ.id)
    : {
        answeredCount: 0,
        correctCount: 0,
        mcCounts: [0, 0, 0, 0] as [number, number, number, number],
      };

  return NextResponse.json(
    {
      session: sessionData,
      playerCount: rawSubs.length,
      leaderboard,
      responseStats,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Phiên đăng nhập đã hết hạn." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json(
      { error: "Mã phòng không hợp lệ." },
      { status: 400 }
    );
  }

  let body: {
    status?: LiveGameStatus;
    currentQuestionIndex?: number;
    kickSubmissionId?: string;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  // Kiểm tra quyền sở hữu phòng
  const { data: existing } = await supabase
    .from("game_sessions")
    .select("id, exam_id, pin_code, status, current_question_index")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json(
      { error: "Không tìm thấy phòng Game Live này." },
      { status: 404 }
    );
  }

  // Xóa 1 học sinh ra khỏi phòng (dùng Admin client vì RLS student_submissions chỉ có policy SELECT cho GV)
  if (body.kickSubmissionId && UUID_RE.test(body.kickSubmissionId)) {
    const admin = createAdminClient();
    const { error: kickErr } = await admin
      .from("student_submissions")
      .delete()
      .eq("id", body.kickSubmissionId)
      .eq("session_id", id);

    if (kickErr) {
      return NextResponse.json(
        { error: "Không thể mời học sinh này ra khỏi phòng." },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { ok: true, session: existing },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const updates: Record<string, unknown> = {};
  if (
    body.status === "waiting" ||
    body.status === "playing" ||
    body.status === "finished"
  ) {
    updates.status = body.status;
  }
  if (
    typeof body.currentQuestionIndex === "number" &&
    Number.isInteger(body.currentQuestionIndex) &&
    body.currentQuestionIndex >= 0
  ) {
    updates.current_question_index = body.currentQuestionIndex;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { ok: true, session: existing },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const { data: updated, error } = await supabase
    .from("game_sessions")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id, exam_id, pin_code, status, current_question_index")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: "Không cập nhật được trạng thái phòng Game." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { ok: true, session: updated },
    { headers: { "Cache-Control": "no-store" } }
  );
}

