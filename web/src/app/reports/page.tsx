import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import {
  hasProAccess,
  isAdminUser,
  resolveUserRole,
} from "@/lib/auth/permissions";
import {
  loadClassReportsForTeacher,
  type ReportClassRow,
} from "@/lib/reports/parentReportServer";
import { ReportsWorkspace } from "@/components/reports/ReportsWorkspace";

interface ProfileRow {
  id: string;
  full_name: string | null;
  school_name: string | null;
  email: string | null;
  role?: "teacher" | "admin";
  plan: "free" | "pro";
  ai_credits: number;
}

async function ReportsContent({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string }>;
}) {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profileData }, { data: classRows }, resolvedParams] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("classes")
        .select("id, name, grade, school_year")
        .eq("user_id", user.id)
        .order("name", { ascending: true }),
      searchParams,
    ]);

  const rawProfile: ProfileRow = (profileData as ProfileRow | null) ?? {
    id: user.id,
    full_name:
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      "",
    school_name: "",
    email: user.email ?? "",
    role: "teacher",
    plan: "free",
    ai_credits: 5,
  };
  const profile: ProfileRow = {
    ...rawProfile,
    role: resolveUserRole(rawProfile.role, user.app_metadata),
  };

  const allClasses = (classRows as ReportClassRow[] | null) ?? [];
  const requestedId = resolvedParams?.classId;
  const selectedClass =
    allClasses.find((c) => c.id === requestedId) ?? allClasses[0] ?? null;

  const initialReports = selectedClass
    ? await loadClassReportsForTeacher(supabase, user.id, selectedClass)
    : [];

  return (
    <AppShell
      fullName={profile.full_name ?? ""}
      email={profile.email ?? user.email ?? ""}
      role={profile.role ?? "teacher"}
      plan={profile.plan}
      aiCredits={profile.ai_credits}
      activePath="/reports"
      pageTitle="Phiếu nhận xét & Zalo Phụ huynh"
    >
      <main
        id="main-content"
        className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        <ReportsWorkspace
          key={`${user.id}-${selectedClass?.id ?? "none"}`}
          allClasses={allClasses}
          selectedClass={selectedClass}
          initialReports={initialReports}
          teacherName={profile.full_name ?? ""}
          schoolName={profile.school_name ?? ""}
          isPro={hasProAccess(profile)}
          isAdmin={isAdminUser(profile)}
          initialAiCredits={profile.ai_credits}
        />
      </main>
    </AppShell>
  );
}

export default function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang tải phiếu nhận xét phụ huynh...
        </div>
      }
    >
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  );
}

