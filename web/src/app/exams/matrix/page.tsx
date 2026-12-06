import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/layout/AppHeader";
import {
  MatrixBuilder,
  type InitialExamPayload,
} from "@/components/exams/MatrixBuilder";
import { hasProAccess } from "@/lib/auth/permissions";
import { normalizeLoadedMatrix, type StandardType } from "@/lib/exams/matrix";

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  school_name: string | null;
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

async function MatrixPageContent({
  searchParams,
}: {
  searchParams: Promise<{ examId?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profileData }, resolvedParams] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    searchParams,
  ]);

  const profile: ProfileRow = (profileData as ProfileRow | null) ?? {
    id: user.id,
    full_name:
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      "",
    email: user.email ?? "",
    school_name: "",
    role: "teacher",
    plan: "free",
    ai_credits: 5,
  };

  let initialExam: InitialExamPayload | null = null;
  const requestedId = resolvedParams?.examId;

  if (requestedId) {
    const { data: examRow } = await supabase
      .from("exams")
      .select(
        "id, title, subject, grade, standard_type, duration_minutes, matrix_json"
      )
      .eq("id", requestedId)
      .maybeSingle();

    if (examRow) {
      const typed = examRow as RawExamRow;
      const std: StandardType =
        typed.standard_type === "tt27" ? "tt27" : "cv7991";
      initialExam = {
        id: typed.id,
        title: typed.title,
        subject: typed.subject ?? "",
        grade: typed.grade ?? "",
        standard_type: std,
        duration_minutes: typed.duration_minutes ?? 45,
        matrix: normalizeLoadedMatrix(typed.matrix_json, std),
      };
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AppHeader
        fullName={profile.full_name ?? ""}
        email={profile.email ?? user.email ?? ""}
        role={profile.role ?? "teacher"}
        plan={profile.plan}
        aiCredits={profile.ai_credits}
        activePath="/exams"
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <MatrixBuilder
          userId={user.id}
          schoolName={profile.school_name ?? ""}
          teacherName={profile.full_name ?? ""}
          isPro={hasProAccess(profile)}
          initialExam={initialExam}
        />
      </main>
    </div>
  );
}

export default function ExamMatrixPage({
  searchParams,
}: {
  searchParams: Promise<{ examId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Đang mở công cụ dựng Ma trận &amp; Đặc tả...
        </div>
      }
    >
      <MatrixPageContent searchParams={searchParams} />
    </Suspense>
  );
}

