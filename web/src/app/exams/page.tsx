import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { ExamsList, type ExamListItem } from "@/components/exams/ExamsList";
import { resolveUserRole } from "@/lib/auth/permissions";
import {
  extractLinkedClassFromMatrixJson,
  type TeacherClassOption,
} from "@/lib/profile/teachingDefaults";

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  role?: "teacher" | "admin";
  plan: "free" | "pro";
  ai_credits: number;
}

interface RawExamListRow {
  id: string;
  title: string;
  subject: string | null;
  grade: string | null;
  standard_type: string;
  duration_minutes: number;
  total_points: number;
  updated_at: string;
  matrix_json: unknown;
  exam_questions?: { count: number }[] | null;
}

async function ExamsContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profileData }, { data: examsData }, { data: classesData }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("exams")
        .select(
          "id, title, subject, grade, standard_type, duration_minutes, total_points, updated_at, matrix_json, exam_questions(count)"
        )
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false }),
      supabase
        .from("classes")
        .select("id, name, grade")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

  const classes: TeacherClassOption[] =
    (classesData as TeacherClassOption[] | null) ?? [];
  const classById = new Map(classes.map((cls) => [cls.id, cls]));

  const initialExams: ExamListItem[] = (
    (examsData as RawExamListRow[] | null) ?? []
  ).map((row) => {
    const linked = extractLinkedClassFromMatrixJson(row.matrix_json);
    const liveClass = linked?.id ? classById.get(linked.id) : undefined;
    return {
      id: row.id,
      title: row.title,
      subject: row.subject,
      grade: row.grade,
      standard_type: row.standard_type,
      duration_minutes: row.duration_minutes,
      total_points: row.total_points,
      updated_at: row.updated_at,
      linked_class_id: liveClass?.id ?? linked?.id ?? null,
      linked_class_name: liveClass?.name ?? linked?.name ?? null,
      question_count: row.exam_questions?.[0]?.count ?? 0,
    };
  });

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

  return (
    <AppShell
      fullName={profile.full_name ?? ""}
      email={profile.email ?? user.email ?? ""}
      role={profile.role ?? "teacher"}
      plan={profile.plan}
      aiCredits={profile.ai_credits}
      activePath="/exams"
      pageTitle="Đề thi & Ma trận"
    >
      <main
        id="main-content"
        className="exam-workspace mx-auto w-full min-w-0 max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        <ExamsList
          key={user.id}
          userId={user.id}
          initialExams={initialExams}
          classes={classes}
        />
      </main>
    </AppShell>
  );
}

export default function ExamsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang tải danh sách đề thi &amp; ma trận...
        </div>
      }
    >
      <ExamsContent />
    </Suspense>
  );
}
