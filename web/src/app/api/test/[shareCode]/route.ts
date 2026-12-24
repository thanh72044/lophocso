import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  extractOnlineHomeworkSettings,
  isHomeworkDeadlinePassed,
  sanitizeHomeworkQuestionsForStudent,
} from "@/lib/exams/onlineHomework";
import {
  loadHomeworkClassTeamOptions,
  type HomeworkExamCoreRow,
} from "@/lib/exams/onlineHomeworkServer";

const SHARE_CODE_RE = /^[a-zA-Z0-9_-]{4,32}$/;

export async function GET(
  _request: Request,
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
      return NextResponse.json({
        state: "closed",
        exam: {
          title: exam.title,
          subject: exam.subject ?? "",
          grade: exam.grade ?? "",
          shareCode,
          deadlineAt: settings.deadlineAt,
        },
      });
    }

    if (isHomeworkDeadlinePassed(settings.deadlineAt, Date.now())) {
      return NextResponse.json({
        state: "expired",
        exam: {
          title: exam.title,
          subject: exam.subject ?? "",
          grade: exam.grade ?? "",
          shareCode,
          deadlineAt: settings.deadlineAt,
        },
      });
    }

    const [{ data: questionRows }, classTeamData] = await Promise.all([
      admin
        .from("exam_questions")
        .select("*")
        .eq("exam_id", exam.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      loadHomeworkClassTeamOptions(admin, exam),
    ]);

    const questions = (
      (questionRows as Record<string, unknown>[] | null) ?? []
    ).map(normalizeQuestionRow);
    const safeQuestions = sanitizeHomeworkQuestionsForStudent(questions);

    return NextResponse.json({
      state: "open",
      exam: {
        id: exam.id,
        title: exam.title,
        subject: exam.subject ?? "",
        grade: exam.grade ?? "",
        shareCode,
        durationMinutes: settings.durationMinutes,
        deadlineAt: settings.deadlineAt,
        instructions: settings.instructions,
        showReviewAfterSubmit: settings.showReviewAfterSubmit,
        linkedClassName: classTeamData.linkedClassName,
        classTeamOptions: classTeamData.options,
        defaultClassTeam: classTeamData.defaultValue,
      },
      questions: safeQuestions,
    });
  } catch (err) {
    console.error("GET /api/test/[shareCode] error:", err);
    return NextResponse.json(
      { error: "Không thể tải đề thi Online lúc này." },
      { status: 500 }
    );
  }
}

