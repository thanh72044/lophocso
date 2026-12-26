import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeLoadedMatrix, type StandardType } from "@/lib/exams/matrix";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import type { LiveSubmittedAnswer } from "@/lib/game/liveGame";
import {
  extractOnlineHomeworkSettings,
  gradeHomeworkSubmission,
  isHomeworkDeadlinePassed,
} from "@/lib/exams/onlineHomework";
import {
  getOrCreateHomeworkSession,
  type HomeworkExamCoreRow,
} from "@/lib/exams/onlineHomeworkServer";

const SHARE_CODE_RE = /^[a-zA-Z0-9_-]{4,32}$/;

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode: rawCode } = await context.params;
    const shareCode = (rawCode ?? "").trim();

    if (!SHARE_CODE_RE.test(shareCode)) {
      return NextResponse.json(
        { error: "Mã link bài thi không hợp lệ." },
        { status: 400 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      studentName?: string;
      className?: string;
      answers?: Record<string, LiveSubmittedAnswer>;
      essayResponses?: Record<string, string>;
      durationSeconds?: number;
    };

    const studentName = String(body.studentName ?? "").trim().slice(0, 60);
    if (studentName.length < 2) {
      return NextResponse.json(
        { error: "Em hãy nhập đầy đủ họ và tên (tối thiểu 2 ký tự) trước khi nộp bài." },
        { status: 400 }
      );
    }

    const className = String(body.className ?? "").trim().slice(0, 40) || null;
    const submittedAnswers =
      body.answers && typeof body.answers === "object" && !Array.isArray(body.answers)
        ? body.answers
        : {};
    const essayResponses =
      body.essayResponses &&
      typeof body.essayResponses === "object" &&
      !Array.isArray(body.essayResponses)
        ? body.essayResponses
        : {};

    const admin = createAdminClient();
    const { data: examRow } = await admin
      .from("exams")
      .select(
        "id, user_id, title, subject, grade, standard_type, duration_minutes, matrix_json, share_code, is_online_open"
      )
      .eq("share_code", shareCode)
      .maybeSingle();

    if (!examRow) {
      return NextResponse.json(
        { error: "Không tìm thấy bài thi với đường link này." },
        { status: 404 }
      );
    }

    const exam = examRow as HomeworkExamCoreRow;
    const settings = extractOnlineHomeworkSettings(
      exam.matrix_json,
      exam.duration_minutes
    );

    if (!exam.is_online_open) {
      return NextResponse.json(
        {
          code: "EXAM_CLOSED",
          error: "Giáo viên đã đóng nhận bài cho đề thi này.",
        },
        { status: 403 }
      );
    }

    // Cho phép biên độ 60 giây độ trễ mạng khi tự động nộp lúc hết giờ
    if (isHomeworkDeadlinePassed(settings.deadlineAt, Date.now(), 60)) {
      return NextResponse.json(
        {
          code: "EXAM_EXPIRED",
          error: "Đã quá hạn nộp bài thi Online.",
        },
        { status: 403 }
      );
    }

    const { data: questionRows } = await admin
      .from("exam_questions")
      .select("*")
      .eq("exam_id", exam.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    const questions = (
      (questionRows as Record<string, unknown>[] | null) ?? []
    ).map(normalizeQuestionRow);

    if (questions.length === 0) {
      return NextResponse.json(
        { error: "Đề thi này chưa có câu hỏi nào." },
        { status: 400 }
      );
    }

    const standard: StandardType =
      exam.standard_type === "tt27" ? "tt27" : "cv7991";
    const matrix = normalizeLoadedMatrix(exam.matrix_json, standard);

    const maxDurationSec = Math.max(60, settings.durationMinutes * 60 + 120);
    const durationSeconds = Math.max(
      1,
      Math.min(maxDurationSec, Math.round(Number(body.durationSeconds) || 0))
    );

    const { score, blob, reviewItems } = gradeHomeworkSubmission({
      questions,
      submittedAnswers,
      essayResponses,
      trueFalseScoring: matrix.trueFalseScoring,
      durationSeconds,
    });

    const { session } = await getOrCreateHomeworkSession(admin, exam);

    const { data: inserted, error: insertErr } = await admin
      .from("student_submissions")
      .insert({
        session_id: session.id,
        student_name: studentName,
        class_name: className,
        score,
        answers_json: blob,
      })
      .select("id, submitted_at")
      .single();

    if (insertErr || !inserted) {
      console.error("Insert online homework submission error:", insertErr);
      return NextResponse.json(
        { error: "Không thể lưu kết quả bài làm. Em hãy bấm Nộp lại nhé!" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      submissionId: String(inserted.id),
      submittedAt: String(inserted.submitted_at),
      score,
      correctCount: blob.correctCount,
      totalGradable: blob.totalGradable,
      earnedPoints: blob.earnedPoints,
      totalGradablePoints: blob.totalGradablePoints,
      durationSeconds: blob.durationSeconds,
      showReviewAfterSubmit: settings.showReviewAfterSubmit,
      reviewItems: settings.showReviewAfterSubmit ? reviewItems : [],
    });
  } catch (err) {
    console.error("POST /api/test/[shareCode]/submit error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi chấm điểm bài thi." },
      { status: 500 }
    );
  }
}

