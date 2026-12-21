import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  buildStudentResultReview,
  filterAutoGradableQuestions,
  normalizePinCode,
  parseSubmissionAnswersBlob,
  rankLiveLeaderboard,
  sanitizeAllQuestionsForStudent,
  splitSubmissionsByAdmission,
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
      {
        error: "Bạn đã bị mời ra khỏi phòng hoặc yêu cầu vào phòng bị từ chối.",
        kicked: true,
      },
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

  const { approved } = splitSubmissionsByAdmission(rawSubs);
  const gradable = filterAutoGradableQuestions(
    ((questionRows as Record<string, unknown>[] | null) ?? []).map(
      normalizeQuestionRow
    )
  );

  // Nếu học sinh đang chờ duyệt (vào sau khi phòng đã bắt đầu & tự khóa) -> KHÔNG trả câu hỏi
  if (myBlob.admissionStatus === "pending") {
    return NextResponse.json(
      {
        sessionId: sessionData.id,
        pinCode: sessionData.pin_code,
        examTitle: examData?.title ?? "Phòng Game LớpHọcSố",
        status: sessionData.status,
        admissionStatus: "pending",
        totalQuestions: gradable.length,
        playerCount: approved.length,
        questions: [],
        answeredQuestionIds: [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const answeredQuestionIds = Object.keys(myBlob.answers);

  // Trong lúc đang chơi: trả toàn bộ danh sách câu hỏi an toàn (KHÔNG đáp án, KHÔNG điểm, KHÔNG đúng/sai)
  if (sessionData.status !== "finished") {
    const safeQuestions =
      sessionData.status === "playing"
        ? sanitizeAllQuestionsForStudent(gradable)
        : [];
    return NextResponse.json(
      {
        sessionId: sessionData.id,
        pinCode: sessionData.pin_code,
        examTitle: examData?.title ?? "Phòng Game LớpHọcSố",
        status: sessionData.status,
        admissionStatus: "approved",
        totalQuestions: gradable.length,
        playerCount: approved.length,
        questions: safeQuestions,
        answeredQuestionIds,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // CHỈ khi hết giờ hoặc giáo viên bấm kết thúc sớm (`finished`) mới công bố kết quả, điểm, hạng & đáp án!
  const leaderboard = rankLiveLeaderboard(approved);
  const myRankEntry = leaderboard.find((e) => e.submissionId === submissionId);
  const reviewItems = buildStudentResultReview(gradable, myBlob.answers);

  return NextResponse.json(
    {
      sessionId: sessionData.id,
      pinCode: sessionData.pin_code,
      examTitle: examData?.title ?? "Phòng Game LớpHọcSố",
      status: "finished",
      admissionStatus: "approved",
      totalQuestions: gradable.length,
      playerCount: approved.length,
      questions: [],
      answeredQuestionIds,
      myStats: {
        livePoints: myBlob.livePoints,
        score: Number(myRow.score) || 0,
        correctCount: myBlob.correctCount,
        streak: myBlob.streak,
        rank: myRankEntry?.rank ?? 1,
      },
      topLeaderboard: leaderboard.slice(0, 5),
      reviewItems,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
