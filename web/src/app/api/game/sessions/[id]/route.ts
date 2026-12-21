import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits, resolveUserRole } from "@/lib/auth/permissions";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  computeQuestionResponseStats,
  filterAutoGradableQuestions,
  parseSubmissionAnswersBlob,
  rankLiveLeaderboard,
  splitSubmissionsByAdmission,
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
    submitted_at?: string;
  }[];

  const { approved, pending } = splitSubmissionsByAdmission(rawSubs);

  const gradable = filterAutoGradableQuestions(
    ((questionRows as Record<string, unknown>[] | null) ?? []).map(
      normalizeQuestionRow
    )
  );

  const leaderboard = rankLiveLeaderboard(approved);
  const completedAllCount = leaderboard.filter(
    (entry) => gradable.length > 0 && entry.answeredCount >= gradable.length
  ).length;

  const questionStats = gradable.map((q, idx) => {
    const st = computeQuestionResponseStats(approved, q.id);
    return {
      questionId: q.id,
      index: idx,
      content: q.content,
      answeredCount: st.answeredCount,
      correctCount: st.correctCount,
    };
  });

  return NextResponse.json(
    {
      session: sessionData,
      isLocked: sessionData.status === "playing",
      playerCount: approved.length,
      completedAllCount,
      pendingPlayers: pending,
      leaderboard,
      questionStats,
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
    approveSubmissionId?: string;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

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

  // 1. Mời ra khỏi phòng (Kick out) hoặc từ chối yêu cầu chờ duyệt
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

  // 2. Chấp nhận học sinh từ hàng chờ duyệt vào phòng đang chơi
  if (body.approveSubmissionId && UUID_RE.test(body.approveSubmissionId)) {
    const admin = createAdminClient();
    const [{ data: profileData }, { data: allSubs }] = await Promise.all([
      supabase.from("profiles").select("plan, role").eq("id", user.id).maybeSingle(),
      admin
        .from("student_submissions")
        .select("id, student_name, class_name, answers_json")
        .eq("session_id", id),
    ]);

    const profileRow = profileData as {
      role?: "teacher" | "admin";
      plan?: "free" | "pro";
    } | null;
    const limits = getPlanLimits({
      role: resolveUserRole(profileRow?.role, user.app_metadata),
      plan: profileRow?.plan ?? "free",
    });

    const typedSubs = (allSubs ?? []) as {
      id: string;
      student_name: string;
      class_name: string | null;
      answers_json: unknown;
    }[];
    const { approved } = splitSubmissionsByAdmission(typedSubs);
    const target = typedSubs.find((s) => s.id === body.approveSubmissionId);

    if (!target) {
      return NextResponse.json(
        { error: "Không tìm thấy học sinh này trong hàng chờ." },
        { status: 404 }
      );
    }

    if (approved.length >= limits.maxLivePlayers) {
      return NextResponse.json(
        {
          error: `Phòng đã đủ tối đa ${limits.maxLivePlayers} học sinh theo gói hiện tại.`,
        },
        { status: 403 }
      );
    }

    const blob = parseSubmissionAnswersBlob(target.answers_json);
    const { error: approveErr } = await admin
      .from("student_submissions")
      .update({
        answers_json: {
          ...blob,
          admissionStatus: "approved",
        },
      })
      .eq("id", target.id)
      .eq("session_id", id);

    if (approveErr) {
      return NextResponse.json(
        { error: "Không chấp nhận được học sinh này vào phòng." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { ok: true, session: existing },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // 3. Cập nhật trạng thái phòng (waiting -> playing [tự khóa] -> finished [công bố kết quả])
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
