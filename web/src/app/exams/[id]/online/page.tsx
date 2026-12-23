import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AppShell } from "@/components/layout/AppShell";
import { hasProAccess, resolveUserRole } from "@/lib/auth/permissions";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import { filterAutoGradableQuestions } from "@/lib/game/liveGame";
import {
  buildHomeworkAnalytics,
  extractOnlineHomeworkSettings,
} from "@/lib/exams/onlineHomework";
import {
  ensureExamShareCode,
  fetchHomeworkSubmissions,
  findHomeworkSession,
  type HomeworkExamCoreRow,
} from "@/lib/exams/onlineHomeworkServer";
import { OnlineHomeworkDashboard } from "@/components/exams/OnlineHomeworkDashboard";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  role?: "teacher" | "admin";
  plan: "free" | "pro";
  ai_credits: number;
}

async function OnlineHomeworkContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  if (!UUID_RE.test(id)) {
    notFound();
  }

  const [{ data: profileData }, { data: examData }, { data: questionRows }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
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

  if (!examData) {
    notFound();
  }

  const rawProfile: ProfileRow = (profileData as ProfileRow | null) ?? {
    id: user.id,
    full_name:
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      "",
    email: user.email ?? "",
    role: "teacher",
    plan: "free",
    ai_credits: 5,
  };
  const profile: ProfileRow = {
    ...rawProfile,
    role: resolveUserRole(rawProfile.role, user.app_metadata),
  };

  const exam = examData as HomeworkExamCoreRow;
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

  return (
    <AppShell
      fullName={profile.full_name ?? ""}
      email={profile.email ?? user.email ?? ""}
      role={profile.role ?? "teacher"}
      plan={profile.plan}
      aiCredits={profile.ai_credits}
      activePath="/exams"
      pageTitle="Giao đề thi Online & Bảng điểm"
    >
      <main
        id="main-content"
        className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        <OnlineHomeworkDashboard
          key={`${user.id}-${exam.id}`}
          initialExam={{
            id: exam.id,
            title: exam.title,
            subject: exam.subject ?? "",
            grade: exam.grade ?? "",
            shareCode,
            isOnlineOpen: Boolean(exam.is_online_open),
            durationMinutes: exam.duration_minutes ?? 45,
          }}
          initialSettings={settings}
          questionCounts={{
            total: questions.length,
            gradable: gradable.length,
            essay: questions.length - gradable.length,
          }}
          initialSubmissions={submissions}
          initialAnalytics={analytics}
          isPro={hasProAccess(profile)}
        />
      </main>
    </AppShell>
  );
}

export default function ExamOnlineHomeworkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang tải bảng quản lý thi Online...
        </div>
      }
    >
      <OnlineHomeworkContent params={params} />
    </Suspense>
  );
}

