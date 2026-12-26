import { Suspense } from "react";
import { connection } from "next/server";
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
import {
  StudentOnlineTest,
  type PublicOnlineExamInfo,
} from "@/components/test/StudentOnlineTest";

const SHARE_CODE_RE = /^[a-zA-Z0-9_-]{4,32}$/;

async function PublicTestLoader({
  params,
}: {
  params: Promise<{ shareCode: string }>;
}) {
  await connection();
  const { shareCode: rawCode } = await params;
  const shareCode = (rawCode ?? "").trim();

  if (!SHARE_CODE_RE.test(shareCode)) {
    return <StudentOnlineTest state="not_found" questions={[]} />;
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
    return <StudentOnlineTest state="not_found" questions={[]} />;
  }

  const exam = examRow as HomeworkExamCoreRow;
  const settings = extractOnlineHomeworkSettings(
    exam.matrix_json,
    exam.duration_minutes
  );

  const publicExam: PublicOnlineExamInfo = {
    id: exam.id,
    title: exam.title,
    subject: exam.subject ?? "",
    grade: exam.grade ?? "",
    shareCode,
    durationMinutes: settings.durationMinutes,
    deadlineAt: settings.deadlineAt,
    instructions: settings.instructions,
    showReviewAfterSubmit: settings.showReviewAfterSubmit,
  };

  if (!exam.is_online_open) {
    return (
      <StudentOnlineTest state="closed" exam={publicExam} questions={[]} />
    );
  }

  if (isHomeworkDeadlinePassed(settings.deadlineAt, new Date().getTime())) {
    return (
      <StudentOnlineTest state="expired" exam={publicExam} questions={[]} />
    );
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

  return (
    <StudentOnlineTest
      state="open"
      exam={{
        ...publicExam,
        linkedClassName: classTeamData.linkedClassName,
        classTeamOptions: classTeamData.options,
        defaultClassTeam: classTeamData.defaultValue,
      }}
      questions={safeQuestions}
    />
  );
}

export default function PublicOnlineTestPage({
  params,
}: {
  params: Promise<{ shareCode: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang tải đề thi Online...
        </div>
      }
    >
      <PublicTestLoader params={params} />
    </Suspense>
  );
}

