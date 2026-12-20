import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeLoadedMatrix, type StandardType } from "@/lib/exams/matrix";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  computeSafeNumericScore,
  filterAutoGradableQuestions,
  gradeLiveAnswer,
  parseSubmissionAnswersBlob,
  rankLiveLeaderboard,
  type GradedAnswerRecord,
  type LiveSubmittedAnswer,
  type SubmissionAnswersBlob,
} from "@/lib/game/liveGame";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let body: {
    sessionId?: string;
    submissionId?: string;
    playerToken?: string;
    questionId?: string;
    answer?: LiveSubmittedAnswer;
    elapsedMs?: number;
    timeLimitSec?: number;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const sessionId = String(body.sessionId ?? "").trim();
  const submissionId = String(body.submissionId ?? "").trim();
  const playerToken = String(body.playerToken ?? "").trim();
  const questionId = String(body.questionId ?? "").trim();

  if (
    !UUID_RE.test(sessionId) ||
    !UUID_RE.test(submissionId) ||
    !UUID_RE.test(questionId) ||
    !playerToken ||
    !body.answer
  ) {
    return NextResponse.json(
      { error: "Dữ liệu gửi đáp án không hợp lệ." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const [{ data: sessionData }, { data: subRow }] = await Promise.all([
    admin
      .from("game_sessions")
      .select("id, exam_id, pin_code, status, current_question_index")
      .eq("id", sessionId)
      .maybeSingle(),
    admin
      .from("student_submissions")
      .select("id, session_id, student_name, class_name, score, answers_json")
      .eq("id", submissionId)
      .eq("session_id", sessionId)
      .maybeSingle(),
  ]);

  if (!sessionData) {
    return NextResponse.json(
      { error: "Không tìm thấy phòng Game này." },
      { status: 404 }
    );
  }

  if (sessionData.status !== "playing") {
    return NextResponse.json(
      { error: "Câu hỏi chưa được mở hoặc phòng Game đã kết thúc." },
      { status: 400 }
    );
  }

  if (!subRow) {
    return NextResponse.json(
      { error: "Không tìm thấy thông tin người chơi trong phòng." },
      { status: 404 }
    );
  }

  const blob = parseSubmissionAnswersBlob(subRow.answers_json);
  if (!blob._token || blob._token !== playerToken) {
    return NextResponse.json(
      { error: "Không hợp lệ mã xác thực người chơi." },
      { status: 403 }
    );
  }

  // Chống gửi lại đáp án 2 lần cho cùng 1 câu hỏi
  if (blob.answers[questionId]) {
    const existing = blob.answers[questionId];
    return NextResponse.json(
      {
        alreadyAnswered: true,
        isCorrect: existing.isCorrect,
        accuracy: existing.accuracy,
        livePointsEarned: existing.livePoints,
        totalLivePoints: blob.livePoints,
        streak: blob.streak,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const [{ data: examData }, { data: questionRows }] = await Promise.all([
    admin
      .from("exams")
      .select("id, standard_type, matrix_json")
      .eq("id", sessionData.exam_id)
      .maybeSingle(),
    admin
      .from("exam_questions")
      .select("*")
      .eq("exam_id", sessionData.exam_id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const gradable = filterAutoGradableQuestions(
    ((questionRows as Record<string, unknown>[] | null) ?? []).map(
      normalizeQuestionRow
    )
  );
  const activeQuestion = gradable[sessionData.current_question_index];

  if (!activeQuestion || activeQuestion.id !== questionId) {
    return NextResponse.json(
      { error: "Câu hỏi này hiện đã chuyển sang câu khác." },
      { status: 409 }
    );
  }

  const standard: StandardType =
    examData?.standard_type === "tt27" ? "tt27" : "cv7991";
  const matrix = normalizeLoadedMatrix(examData?.matrix_json, standard);

  // Chấm điểm bảo mật hoàn toàn trên server
  const graded = gradeLiveAnswer({
    question: activeQuestion,
    submitted: body.answer,
    trueFalseScoring: matrix.trueFalseScoring,
    elapsedMs: Number(body.elapsedMs) || 0,
    timeLimitSec: Number(body.timeLimitSec) || 30,
  });

  const record: GradedAnswerRecord = {
    questionId: activeQuestion.id,
    questionType: activeQuestion.question_type as Exclude<
      typeof activeQuestion.question_type,
      "essay"
    >,
    submitted: body.answer,
    isCorrect: graded.isCorrect,
    accuracy: graded.accuracy,
    earnedExamPoints: graded.earnedExamPoints,
    livePoints: graded.livePoints,
    answeredAt: new Date().toISOString(),
  };

  const nextAnswers = {
    ...blob.answers,
    [activeQuestion.id]: record,
  };
  const nextStreak = graded.isCorrect ? blob.streak + 1 : 0;
  const nextBlob: SubmissionAnswersBlob = {
    _token: blob._token,
    livePoints: blob.livePoints + graded.livePoints,
    correctCount: blob.correctCount + (graded.isCorrect ? 1 : 0),
    streak: nextStreak,
    answers: nextAnswers,
  };

  const totalExamPoints = gradable.reduce(
    (sum, q) => sum + (Number(q.points) || 0),
    0
  );
  const safeScore = computeSafeNumericScore(nextAnswers, totalExamPoints);

  const { error: updateErr } = await admin
    .from("student_submissions")
    .update({
      score: safeScore,
      answers_json: nextBlob,
    })
    .eq("id", submissionId)
    .eq("session_id", sessionId);

  if (updateErr) {
    return NextResponse.json(
      { error: "Không lưu được câu trả lời. Vui lòng thử lại." },
      { status: 500 }
    );
  }

  // Tính thứ hạng tức thì
  const { data: allSubs } = await admin
    .from("student_submissions")
    .select("id, student_name, class_name, score, answers_json")
    .eq("session_id", sessionId);
  const leaderboard = rankLiveLeaderboard(
    (allSubs ?? []) as {
      id: string;
      student_name: string;
      class_name: string | null;
      score: number;
      answers_json: unknown;
    }[]
  );
  const myEntry = leaderboard.find((e) => e.submissionId === submissionId);

  return NextResponse.json(
    {
      isCorrect: graded.isCorrect,
      accuracy: graded.accuracy,
      livePointsEarned: graded.livePoints,
      totalLivePoints: nextBlob.livePoints,
      score: safeScore,
      streak: nextStreak,
      rank: myEntry?.rank ?? 1,
      totalPlayers: leaderboard.length,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

