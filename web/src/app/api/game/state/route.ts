import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  filterAutoGradableQuestions,
  normalizePinCode,
  parseSubmissionAnswersBlob,
  rankLiveLeaderboard,
  sanitizeQuestionForStudent,
} from "@/lib/game/liveGame";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const pinCode = normalizePinCode(searchParams.get("pin") ?? "");
  const submissionId = (searchParams.get("submissionId") ?? "").trim();
  const token = (searchParams.get("token") ?? "").trim();

  if (pinCode.length !== 6 || !UUID_RE.test(submissionId) || !token) {
    return NextResponse.json(
      { error: "Thiếu thông tin xác thực phiên chơi." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: sessionData } = await admin
    .from("game_sessions")
    .select("id, exam_id, pin_code, status, current_question_index")
    .eq("pin_code", pinCode)
    .eq("mode", "live_qr")
    .maybeSingle();

  if (!sessionData) {
    return NextResponse.json(
      { error: "Phòng Game không tồn tại hoặc đã đóng." },
      { status: 404 }
    );
  }

  const [{ data: allSubs }, { data: examData }, { data: questionRows }] =
    await Promise.all([
      admin
        .from("student_submissions")
        .select("id, student_name, class_name, score, answers_json")
        .eq("session_id", sessionData.id),
      admin
        .from("exams")
        .select("id, title")
        .eq("id", sessionData.exam_id)
        .maybeSingle(),
      admin
        .from("exam_questions")
        .select("*")
        .eq("exam_id", sessionData.exam_id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

  const rawSubs = (allSubs ?? []) as {
    id: string;
    student_name: string;
    class_name: string | null;
    score: number;
    answers_json: unknown;
  }[];

  const myRow = rawSubs.find((row) => row.id === submissionId);
  if (!myRow) {
    return NextResponse.json(
      { error: "Bạn không còn ở trong phòng Game này.", kicked: true },
      { status: 404 }
    );
  }

  const myBlob = parseSubmissionAnswersBlob(myRow.answers_json);
  if (!myBlob._token || myBlob._token !== token) {
    return NextResponse.json(
      { error: "Mã xác thực người chơi không khớp." },
      { status: 403 }
    );
  }

  const gradable = filterAutoGradableQuestions(
    ((questionRows as Record<string, unknown>[] | null) ?? []).map(
      normalizeQuestionRow
    )
  );
  const currentRawQ = gradable[sessionData.current_question_index] ?? null;
  const safeCurrentQuestion =
    sessionData.status === "playing" && currentRawQ
      ? sanitizeQuestionForStudent(
          currentRawQ,
          sessionData.current_question_index,
          gradable.length
        )
      : null;

  const currentAnswer = currentRawQ ? myBlob.answers[currentRawQ.id] ?? null : null;

  const leaderboard = rankLiveLeaderboard(rawSubs);
  const myRankEntry = leaderboard.find((e) => e.submissionId === submissionId);

  return NextResponse.json(
    {
      sessionId: sessionData.id,
      pinCode: sessionData.pin_code,
      examTitle: examData?.title ?? "Phòng Game LớpHọcSố",
      status: sessionData.status,
      currentQuestionIndex: sessionData.current_question_index,
      totalQuestions: gradable.length,
      playerCount: rawSubs.length,
      currentQuestion: safeCurrentQuestion,
      myAnswerForCurrent: currentAnswer
        ? {
            isCorrect: currentAnswer.isCorrect,
            accuracy: currentAnswer.accuracy,
            livePointsEarned: currentAnswer.livePoints,
          }
        : null,
      myStats: {
        livePoints: myBlob.livePoints,
        score: Number(myRow.score) || 0,
        correctCount: myBlob.correctCount,
        streak: myBlob.streak,
        rank: myRankEntry?.rank ?? 1,
      },
      topLeaderboard:
        sessionData.status === "finished" ? leaderboard.slice(0, 5) : undefined,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

