import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeLoadedMatrix, type StandardType } from "@/lib/exams/matrix";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  computeSafeNumericScore,
  filterAutoGradableQuestions,
  gradeLiveAnswer,
  parseSubmissionAnswersBlob,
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
      .select("id, exam_id, pin_code, status")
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
      { error: "Bài làm chưa bắt đầu hoặc đã hết giờ nộp bài." },
      { status: 400 }
    );
  }

  if (!subRow) {
    return NextResponse.json(
      { error: "Bạn không còn ở trong phòng Game này.", kicked: true },
      { status: 404 }
    );
  }

  const blob = parseSubmissionAnswersBlob(subRow.answers_json);
  if (!blob._token || blob._token !== playerToken) {
    return NextResponse.json(
      { error: "Mã xác thực người chơi không khớp." },
      { status: 403 }
    );
  }

  if (blob.admissionStatus !== "approved") {
    return NextResponse.json(
      { error: "Bạn đang chờ thầy cô chấp nhận vào phòng." },
      { status: 403 }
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
  const targetQuestion = gradable.find((q) => q.id === questionId);

  if (!targetQuestion) {
    return NextResponse.json(
      { error: "Câu hỏi không thuộc đề thi này." },
      { status: 404 }
    );
  }

  // Chống gửi lại đáp án 2 lần cho cùng 1 câu (KHÔNG tiết lộ đúng/sai khi đang chơi!)
  if (blob.answers[questionId]) {
    const answeredCount = Object.keys(blob.answers).length;
    return NextResponse.json(
      {
        accepted: true,
        alreadyAnswered: true,
        answeredCount,
        totalQuestions: gradable.length,
        finishedAll: answeredCount >= gradable.length,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const standard: StandardType =
    examData?.standard_type === "tt27" ? "tt27" : "cv7991";
  const matrix = normalizeLoadedMatrix(examData?.matrix_json, standard);

  // Chấm điểm âm thầm trên server (giữ kín kết quả cho đến khi hết giờ hoặc GV kết thúc sớm)
  const graded = gradeLiveAnswer({
    question: targetQuestion,
    submitted: body.answer,
    trueFalseScoring: matrix.trueFalseScoring,
    elapsedMs: Number(body.elapsedMs) || 0,
    timeLimitSec: Number(body.timeLimitSec) || 30,
  });

  const record: GradedAnswerRecord = {
    questionId: targetQuestion.id,
    questionType: targetQuestion.question_type as Exclude<
      typeof targetQuestion.question_type,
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
    [targetQuestion.id]: record,
  };
  const nextStreak = graded.isCorrect ? blob.streak + 1 : 0;
  const nextBlob: SubmissionAnswersBlob = {
    _token: blob._token,
    admissionStatus: "approved",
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

  const answeredCount = Object.keys(nextAnswers).length;
  // CHỈ trả về xác nhận đã ghi nhận đáp án (không trả isCorrect / điểm lúc đang thi!)
  return NextResponse.json(
    {
      accepted: true,
      answeredCount,
      totalQuestions: gradable.length,
      finishedAll: answeredCount >= gradable.length,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
