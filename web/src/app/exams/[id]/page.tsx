import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { QuestionBankWorkspace } from "@/components/exams/QuestionBankWorkspace";
import {
  getPlanLimits,
  hasProAccess,
  isAdminUser,
  resolveUserRole,
} from "@/lib/auth/permissions";
import { normalizeLoadedMatrix, type StandardType } from "@/lib/exams/matrix";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import { extractLinkedClassFromMatrixJson } from "@/lib/profile/teachingDefaults";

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

interface RawExamRow {
  id: string;
  title: string;
  subject: string | null;
  grade: string | null;
  standard_type: string;
  duration_minutes: number;
  matrix_json: unknown;
}

async function ExamQuestionBankContent({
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
          "id, title, subject, grade, standard_type, duration_minutes, matrix_json"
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

  const typedExam = examData as RawExamRow;
  const standard: StandardType =
    typedExam.standard_type === "tt27" ? "tt27" : "cv7991";
  const matrix = normalizeLoadedMatrix(typedExam.matrix_json, standard);
  const linked = extractLinkedClassFromMatrixJson(typedExam.matrix_json);
  const initialQuestions = (
    (questionRows as Record<string, unknown>[] | null) ?? []
  ).map(normalizeQuestionRow);

  const planLimits = getPlanLimits(profile);

  return (
    <AppShell
      fullName={profile.full_name ?? ""}
      email={profile.email ?? user.email ?? ""}
      role={profile.role ?? "teacher"}
      plan={profile.plan}
      aiCredits={profile.ai_credits}
      activePath="/exams"
      pageTitle="Ngân hàng câu hỏi & AI"
    >
      <main
        id="main-content"
        className="exam-workspace mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        <QuestionBankWorkspace
          key={`${user.id}-${typedExam.id}`}
          userId={user.id}
          exam={{
            id: typedExam.id,
            title: typedExam.title,
            subject: typedExam.subject ?? "",
            grade: typedExam.grade ?? "",
            durationMinutes: typedExam.duration_minutes ?? 45,
            linkedClassName: linked?.name ?? "",
            matrix,
          }}
          initialQuestions={initialQuestions}
          isAdmin={isAdminUser(profile)}
          isPro={hasProAccess(profile)}
          maxExamVariants={planLimits.maxExamVariants}
          initialAiCredits={profile.ai_credits}
        />
      </main>
    </AppShell>
  );
}

export default function ExamDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang tải ngân hàng câu hỏi...
        </div>
      }
    >
      <ExamQuestionBankContent params={params} />
    </Suspense>
  );
}

