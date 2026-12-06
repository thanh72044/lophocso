import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/layout/AppHeader";
import { ExamsList, type ExamListItem } from "@/components/exams/ExamsList";

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  role?: "teacher" | "admin";
  plan: "free" | "pro";
  ai_credits: number;
}

async function ExamsContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profileData }, { data: examsData }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("exams")
      .select(
        "id, title, subject, grade, standard_type, duration_minutes, total_points, updated_at"
      )
      .order("updated_at", { ascending: false }),
  ]);

  const profile: ProfileRow = (profileData as ProfileRow | null) ?? {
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
        <ExamsList initialExams={(examsData as ExamListItem[] | null) ?? []} />
      </main>
    </div>
  );
}

export default function ExamsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Đang tải danh sách đề thi &amp; ma trận...
        </div>
      }
    >
      <ExamsContent />
    </Suspense>
  );
}

