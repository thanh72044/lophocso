import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { resolveUserRole } from "@/lib/auth/permissions";
import type {
  BehaviorLogRow,
  BehaviorStudentRow,
} from "@/lib/classes/behavior";
import {
  BehaviorBoard,
  type BehaviorClassInfo,
} from "@/components/classes/BehaviorBoard";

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

async function ClassBehaviorContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { id: classId } = await params;
  if (!UUID_RE.test(classId)) {
    notFound();
  }

  const [{ data: profileData }, { data: allClassesData }, { data: studentRows }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("classes")
        .select("id, name, grade, school_year")
        .eq("user_id", user.id)
        .order("name", { ascending: true }),
      supabase
        .from("students")
        .select("id, class_id, order_no, full_name, team_name, total_stars")
        .eq("class_id", classId)
        .eq("user_id", user.id)
        .order("order_no", { ascending: true })
        .order("full_name", { ascending: true }),
    ]);

  const allClasses = (allClassesData as BehaviorClassInfo[] | null) ?? [];
  const currentClass = allClasses.find((c) => c.id === classId);
  if (!currentClass) {
    notFound();
  }

  const students = (studentRows as BehaviorStudentRow[] | null) ?? [];
  const studentIds = students.map((s) => s.id);

  let logs: BehaviorLogRow[] = [];
  if (studentIds.length > 0) {
    const { data: logRows } = await supabase
      .from("behavior_logs")
      .select("id, student_id, points, reason, created_at")
      .eq("user_id", user.id)
      .in("student_id", studentIds)
      .neq("points", 0)
      .order("created_at", { ascending: false })
      .limit(150);
    logs = (logRows as BehaviorLogRow[] | null) ?? [];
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

  return (
    <AppShell
      fullName={profile.full_name ?? ""}
      email={profile.email ?? user.email ?? ""}
      role={profile.role ?? "teacher"}
      plan={profile.plan}
      aiCredits={profile.ai_credits}
      activePath="/classes"
      pageTitle={`Bảng sao Thi đua · Lớp ${currentClass.name}`}
    >
      <main
        id="main-content"
        className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        <BehaviorBoard
          key={`${user.id}-${currentClass.id}`}
          classInfo={currentClass}
          allClasses={allClasses}
          initialStudents={students}
          initialLogs={logs}
          initialNowMs={new Date().getTime()}
        />
      </main>
    </AppShell>
  );
}

export default function ClassBehaviorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang tải bảng sao thi đua...
        </div>
      }
    >
      <ClassBehaviorContent params={params} />
    </Suspense>
  );
}

