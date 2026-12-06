import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/layout/AppHeader";
import {
  ClassesManager,
  type ClassRecord,
  type StudentRecord,
} from "@/components/classes/ClassesManager";
import { getPlanLimits, isAdminUser } from "@/lib/auth/permissions";

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  role?: "teacher" | "admin";
  plan: "free" | "pro";
  ai_credits: number;
}

interface RawClassRow {
  id: string;
  name: string;
  grade: string | null;
  school_year: string | null;
  created_at: string;
  students: { count: number }[] | null;
}

async function ClassesContent({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profileData }, { data: rawClasses }, resolvedParams] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("classes")
        .select("id, name, grade, school_year, created_at, students(count)")
        .order("created_at", { ascending: false }),
      searchParams,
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

  const classes: ClassRecord[] = ((rawClasses as RawClassRow[] | null) ?? []).map(
    (cls) => ({
      id: cls.id,
      name: cls.name,
      grade: cls.grade,
      school_year: cls.school_year,
      created_at: cls.created_at,
      student_count: cls.students?.[0]?.count ?? 0,
    })
  );

  const requestedId = resolvedParams?.classId;
  const selectedClass =
    classes.find((cls) => cls.id === requestedId) ?? classes[0] ?? null;

  let initialStudents: StudentRecord[] = [];
  if (selectedClass) {
    const { data: studentRows } = await supabase
      .from("students")
      .select(
        "id, class_id, order_no, full_name, team_name, parent_share_code, total_stars"
      )
      .eq("class_id", selectedClass.id)
      .order("order_no", { ascending: true })
      .order("created_at", { ascending: true });

    initialStudents = (studentRows as StudentRecord[] | null) ?? [];
  }

  const limits = getPlanLimits(profile);
  const isAdmin = isAdminUser(profile);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AppHeader
        fullName={profile.full_name ?? ""}
        email={profile.email ?? user.email ?? ""}
        role={profile.role ?? "teacher"}
        plan={profile.plan}
        aiCredits={profile.ai_credits}
        activePath="/classes"
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Quản lý Lớp học &amp; Học sinh
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Tạo lớp, chia Tổ 1–4 và dán nhanh danh sách từ Excel chỉ trong 5
              giây.
            </p>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Về trang chủ
          </Link>
        </div>

        <ClassesManager
          userId={user.id}
          initialClasses={classes}
          initialSelectedClassId={selectedClass?.id ?? null}
          initialStudents={initialStudents}
          limits={limits}
          isAdmin={isAdmin}
        />
      </main>
    </div>
  );
}

export default function ClassesPage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Đang tải danh sách lớp học...
        </div>
      }
    >
      <ClassesContent searchParams={searchParams} />
    </Suspense>
  );
}

