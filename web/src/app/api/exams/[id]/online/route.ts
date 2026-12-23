import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import { filterAutoGradableQuestions } from "@/lib/game/liveGame";
import {
  buildHomeworkAnalytics,
  extractOnlineHomeworkSettings,
  mergeOnlineHomeworkSettingsIntoMatrixJson,
  type OnlineHomeworkSettings,
} from "@/lib/exams/onlineHomework";
import {
  ensureExamShareCode,
  fetchHomeworkSubmissions,
  findHomeworkSession,
  getOrCreateHomeworkSession,
  type HomeworkExamCoreRow,
} from "@/lib/exams/onlineHomeworkServer";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để quản lý bài thi Online." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json(
        { error: "Mã đề thi không hợp lệ." },
        { status: 400 }
      );
    }

    const [{ data: examRow }, { data: questionRows }] = await Promise.all([
      supabase
        .from("exams")
        .select(
          "id, user_id, title, subject, grade, standard_type, duration_minutes, matrix_json, share_code, is_online_open"
        )
        .eq("id", id)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("exam_questions")
        .select("*")
        .eq("exam_id", id)
        .eq("user_id", user.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    if (!examRow) {
      return NextResponse.json(
        { error: "Không tìm thấy đề thi này." },
        { status: 404 }
      );
    }

    const exam = examRow as HomeworkExamCoreRow;
    const admin = createAdminClient();
    const shareCode = await ensureExamShareCode(admin, exam);
    const questions = (
      (questionRows as Record<string, unknown>[] | null) ?? []
    ).map(normalizeQuestionRow);
    const gradable = filterAutoGradableQuestions(questions);

    const session = await findHomeworkSession(admin, exam.id);
    const submissions = session
      ? await fetchHomeworkSubmissions(admin, session.id)
      : [];
    const settings = extractOnlineHomeworkSettings(
      exam.matrix_json,
      exam.duration_minutes
    );
    const analytics = buildHomeworkAnalytics(questions, submissions);

    return NextResponse.json({
      exam: {
        id: exam.id,
        title: exam.title,
        subject: exam.subject ?? "",
        grade: exam.grade ?? "",
        shareCode,
        isOnlineOpen: Boolean(exam.is_online_open),
        durationMinutes: exam.duration_minutes ?? 45,
      },
      settings,
      questionCounts: {
        total: questions.length,
        gradable: gradable.length,
        essay: questions.length - gradable.length,
      },
      submissions,
      analytics,
    });
  } catch (err) {
    console.error("GET /api/exams/[id]/online error:", err);
    return NextResponse.json(
      { error: "Không thể tải dữ liệu thi Online lúc này." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để cập nhật cài đặt." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json(
        { error: "Mã đề thi không hợp lệ." },
        { status: 400 }
      );
    }

    const { data: examRow } = await supabase
      .from("exams")
      .select(
        "id, user_id, title, subject, grade, standard_type, duration_minutes, matrix_json, share_code, is_online_open"
      )
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!examRow) {
      return NextResponse.json(
        { error: "Không tìm thấy đề thi này." },
        { status: 404 }
      );
    }

    const exam = examRow as HomeworkExamCoreRow;
    const body = (await request.json().catch(() => ({}))) as {
      isOnlineOpen?: boolean;
      settings?: Partial<OnlineHomeworkSettings>;
      deleteSubmissionId?: string;
    };

    const admin = createAdminClient();

    // Thao tác xóa 1 bài nộp cụ thể
    if (body.deleteSubmissionId) {
      if (!UUID_RE.test(body.deleteSubmissionId)) {
        return NextResponse.json(
          { error: "Mã bài nộp không hợp lệ." },
          { status: 400 }
        );
      }

      const session = await findHomeworkSession(admin, exam.id);
      if (!session) {
        return NextResponse.json(
          { error: "Chưa có dữ liệu bài nộp cho đề thi này." },
          { status: 404 }
        );
      }

      const { error: deleteErr } = await admin
        .from("student_submissions")
        .delete()
        .eq("id", body.deleteSubmissionId)
        .eq("session_id", session.id);

      if (deleteErr) {
        return NextResponse.json(
          { error: "Không thể xóa bài nộp này." },
          { status: 500 }
        );
      }

      return NextResponse.json({ deleted: true, id: body.deleteSubmissionId });
    }

    // Cập nhật trạng thái mở/đóng và cài đặt thi Online
    const currentSettings = extractOnlineHomeworkSettings(
      exam.matrix_json,
      exam.duration_minutes
    );
    const nextSettings: OnlineHomeworkSettings = {
      durationMinutes:
        body.settings?.durationMinutes !== undefined
          ? Math.max(
              1,
              Math.min(240, Math.round(Number(body.settings.durationMinutes)) || 45)
            )
          : currentSettings.durationMinutes,
      deadlineAt:
        body.settings && "deadlineAt" in body.settings
          ? body.settings.deadlineAt &&
            !Number.isNaN(Date.parse(body.settings.deadlineAt))
            ? new Date(body.settings.deadlineAt).toISOString()
            : null
          : currentSettings.deadlineAt,
      showReviewAfterSubmit:
        body.settings?.showReviewAfterSubmit !== undefined
          ? Boolean(body.settings.showReviewAfterSubmit)
          : currentSettings.showReviewAfterSubmit,
      instructions:
        body.settings?.instructions !== undefined
          ? String(body.settings.instructions).trim().slice(0, 500)
          : currentSettings.instructions,
    };

    const nextIsOnlineOpen =
      typeof body.isOnlineOpen === "boolean"
        ? body.isOnlineOpen
        : Boolean(exam.is_online_open);

    const shareCode = await ensureExamShareCode(admin, exam);
    const nextMatrixJson = mergeOnlineHomeworkSettingsIntoMatrixJson(
      exam.matrix_json,
      nextSettings
    );

    const { error: updateErr } = await admin
      .from("exams")
      .update({
        is_online_open: nextIsOnlineOpen,
        matrix_json: nextMatrixJson,
        share_code: shareCode,
        updated_at: new Date().toISOString(),
      })
      .eq("id", exam.id)
      .eq("user_id", user.id);

    if (updateErr) {
      return NextResponse.json(
        { error: "Không thể lưu cài đặt thi Online." },
        { status: 500 }
      );
    }

    if (nextIsOnlineOpen) {
      await getOrCreateHomeworkSession(admin, {
        id: exam.id,
        user_id: exam.user_id,
        share_code: shareCode,
      });
    }

    return NextResponse.json({
      shareCode,
      isOnlineOpen: nextIsOnlineOpen,
      settings: nextSettings,
    });
  } catch (err) {
    console.error("PATCH /api/exams/[id]/online error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi lưu cài đặt thi Online." },
      { status: 500 }
    );
  }
}

