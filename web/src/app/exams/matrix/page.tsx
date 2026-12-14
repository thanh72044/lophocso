import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import {
  MatrixBuilder,
  type InitialExamPayload,
} from "@/components/exams/MatrixBuilder";
import { hasProAccess, resolveUserRole } from "@/lib/auth/permissions";
import { normalizeLoadedMatrix, type StandardType } from "@/lib/exams/matrix";
import { copyMatrixDraft, createFormDraft } from "@/lib/exams/matrixTemplates";
import {
  applyTeachingDefaultsToDraft,
  createDraftForClass,
  extractTeachingDefaults,
  getRecommendedStandard,
  hasTeachingDefaults,
  resolveTeachingDefaultsWithClasses,
  type TeacherClassOption,
} from "@/lib/profile/teachingDefaults";

type MatrixSearchParams = {
  examId?: string;
  copyFrom?: string;
  classId?: string;
  mode?: string;
};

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
  searchParams: Promise<MatrixSearchParams>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const rawTeachingDefaults = extractTeachingDefaults(user.user_metadata);

  const [{ data: profileData }, { data: classesData }, resolvedParams] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("classes")
        .select("id, name, grade")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      searchParams,
    ]);

  const classes: TeacherClassOption[] =
    (classesData as TeacherClassOption[] | null) ?? [];
  const teachingDefaults = resolveTeachingDefaultsWithClasses(
    rawTeachingDefaults,
    classes
  );

  const rawProfile: ProfileRow = (profileData as ProfileRow | null) ?? {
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
  const profile: ProfileRow = {
    ...rawProfile,
    role: resolveUserRole(rawProfile.role, user.app_metadata),
  };

  let initialExam: InitialExamPayload | null = null;
  const requestedId = resolvedParams?.examId || resolvedParams?.copyFrom;
  const requestedClassId = resolvedParams?.classId;
  const isCopy = !resolvedParams?.examId && Boolean(resolvedParams?.copyFrom);
  let copiedFromTitle: string | undefined;

  if (requestedId) {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        requestedId
      )
    )
      notFound();
    const { data: examRow, error } = await supabase
      .from("exams")
      .select(
        "id, title, subject, grade, standard_type, duration_minutes, matrix_json"
      )
      .eq("id", requestedId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error)
      throw new Error("Không tải được hồ sơ ma trận. Vui lòng thử lại.");
    if (!examRow) notFound();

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
      if (isCopy) {
        copiedFromTitle = typed.title;
        const copy = copyMatrixDraft({
          title: initialExam.title,
          subject: initialExam.subject,
          grade: initialExam.grade,
          durationMinutes: initialExam.duration_minutes,
          matrix: initialExam.matrix,
        });
        initialExam = {
          ...initialExam,
          id: null,
          title: copy.title,
          matrix: copy.matrix,
        };
      }
    }
  } else if (requestedClassId) {
    const matchedClass = classes.find((cls) => cls.id === requestedClassId);
    if (matchedClass) {
      const classDraft = createDraftForClass(matchedClass, teachingDefaults);
      initialExam = {
        id: null,
        title: classDraft.title,
        subject: classDraft.subject,
        grade: classDraft.grade,
        standard_type: classDraft.matrix.standard,
        duration_minutes: classDraft.durationMinutes,
        matrix: classDraft.matrix,
      };
    }
  } else if (
    resolvedParams?.mode !== "start" &&
    resolvedParams?.mode !== "advanced" &&
    hasTeachingDefaults(teachingDefaults)
  ) {
    // Giáo viên đã lưu hồ sơ mặc định -> vào thẳng tờ soạn đã điền sẵn, bỏ bước chọn cấp thừa
    const recommendedStandard = getRecommendedStandard(teachingDefaults);
    const base = createFormDraft(recommendedStandard);
    base.durationMinutes = recommendedStandard === "tt27" ? 40 : 45;
    const prefilled = applyTeachingDefaultsToDraft(base, teachingDefaults);
    initialExam = {
      id: null,
      title: prefilled.title,
      subject: prefilled.subject,
      grade: prefilled.grade,
      standard_type: prefilled.matrix.standard,
      duration_minutes: prefilled.durationMinutes,
      matrix: prefilled.matrix,
    };
  }

  const initialView: "start" | "quick" | "advanced" = initialExam
    ? "quick"
    : resolvedParams?.mode === "advanced"
      ? "advanced"
      : "start";

  const defaultsSignature = `${teachingDefaults.defaultGrade}|${teachingDefaults.defaultClassId}|${teachingDefaults.defaultSubject}`;
  const builderKeySuffix = `${user.id}-${
    requestedId ??
    (requestedClassId
      ? `class-${requestedClassId}-${defaultsSignature}`
      : `new-${resolvedParams?.mode ?? "auto"}-${defaultsSignature}`)
  }`;

  return (
    <AppShell
      fullName={profile.full_name ?? ""}
      email={profile.email ?? user.email ?? ""}
      role={profile.role ?? "teacher"}
      plan={profile.plan}
      aiCredits={profile.ai_credits}
      activePath="/exams"
      pageTitle="Soạn Ma trận & Bản đặc tả"
      focusMode
    >
      <main
        id="main-content"
        className="exam-workspace mx-auto w-full min-w-0 max-w-[1680px] flex-1 px-4 py-5 sm:px-5 lg:px-6"
      >
        <MatrixBuilder
          key={`${isCopy ? "copy" : "edit"}-${builderKeySuffix}`}
          userId={user.id}
          schoolName={profile.school_name ?? ""}
          teacherName={profile.full_name ?? ""}
          isPro={hasProAccess(profile)}
          initialExam={initialExam}
          classes={classes}
          teachingDefaults={teachingDefaults}
          initialView={initialView}
          copiedFromTitle={copiedFromTitle}
        />
      </main>
    </AppShell>
  );
}

export default function ExamMatrixPage({
  searchParams,
}: {
  searchParams: Promise<MatrixSearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang mở công cụ dựng Ma trận &amp; Đặc tả...
        </div>
      }
    >
      <MatrixPageContent searchParams={searchParams} />
    </Suspense>
  );
}
