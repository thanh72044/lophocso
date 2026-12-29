import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { ProfileForm } from "@/components/dashboard/ProfileForm";
import { FocusProfileButton } from "@/components/dashboard/FocusProfileButton";
import { StandardQuickRefCard } from "@/components/dashboard/StandardQuickRefCard";
import {
  hasProAccess,
  isAdminUser,
  isBetaFullAccessEnabled,
  resolveUserRole,
} from "@/lib/auth/permissions";
import { ensureBetaAiCreditsIfEligible } from "@/lib/ai/credits";
import {
  extractTeachingDefaults,
  formatTeachingDefaultsSummary,
  getRecommendedStandard,
  resolveTeachingDefaultsWithClasses,
} from "@/lib/profile/teachingDefaults";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Crown,
  FileDown,
  FileSpreadsheet,
  Gamepad2,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  school_name: string | null;
  role?: "teacher" | "admin";
  plan: "free" | "pro";
  ai_credits: number;
  export_credits: number;
}

interface RecentClass {
  id: string;
  name: string;
  grade: string | null;
  school_year: string | null;
}

interface RecentExam {
  id: string;
  title: string;
  subject: string | null;
  grade: string | null;
  standard_type: string;
  exam_questions?: { count: number }[] | null;
}

async function DashboardContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [
    { data: profileData },
    { data: allClassesData, count: classesCount },
    { data: recentExams, count: examsCount },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("classes")
      .select("id, name, grade, school_year", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("exams")
      .select(
        "id, title, subject, grade, standard_type, exam_questions(count)",
        { count: "exact" }
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(4),
  ]);

  const allClasses = (allClassesData as RecentClass[] | null) ?? [];
  const recentClasses = allClasses.slice(0, 4);
  const teachingDefaults = resolveTeachingDefaultsWithClasses(
    extractTeachingDefaults(user.user_metadata),
    allClasses
  );
  const teachingSummary = formatTeachingDefaultsSummary(teachingDefaults);
  const recommendedStandard = getRecommendedStandard(teachingDefaults);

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
    export_credits: 3,
  };
  const role = resolveUserRole(rawProfile.role, user.app_metadata);
  const isAdmin = isAdminUser({ role });
  const effectiveCredits = isAdmin
    ? rawProfile.ai_credits
    : await ensureBetaAiCreditsIfEligible(user.id, rawProfile.ai_credits);

  const profile: ProfileRow = {
    ...rawProfile,
    role,
    ai_credits: effectiveCredits,
  };

  const fullName = profile.full_name ?? "";
  const schoolName = profile.school_name ?? "";
  const email = profile.email ?? user.email ?? "";
  const isBeta = isBetaFullAccessEnabled();
  const isPro = hasProAccess(profile);

  const totalClasses = classesCount ?? 0;
  const totalExams = examsCount ?? 0;
  const hasSchool = schoolName.trim().length > 0;
  const hasFullName = fullName.trim().length > 0;
  const profileStepDone = hasSchool && hasFullName;
  const profileStepBadge = profileStepDone
    ? "Đã xong"
    : !hasSchool
      ? "Thiếu tên trường"
      : "Thiếu họ tên GV";

  const onboardingSteps: {
    done: boolean;
    title: string;
    desc: string;
    badge: string;
    href?: string;
    prefetch?: boolean;
    focusFieldId?: "profile-school" | "profile-fullname";
  }[] = [
    {
      done: profileStepDone,
      title: "1. Cập nhật Hồ sơ, Trường & Khối / Lớp / Môn mặc định",
      desc: "Tự động điền sẵn tiêu đề, Khối, Lớp, Môn học cho bản nháp Ma trận và file Word (.docx).",
      badge: profileStepBadge,
      focusFieldId: profileStepDone
        ? undefined
        : !hasSchool
          ? "profile-school"
          : "profile-fullname",
    },
    {
      done: totalClasses > 0,
      title: "2. Tạo lớp học & import danh sách học sinh",
      desc: "Tải file Excel hoặc dán danh sách trong 5 giây, bật/tắt chia Tổ linh hoạt.",
      badge: totalClasses > 0 ? `${totalClasses} lớp` : "Mở Lớp học →",
      href: "/classes",
    },
    {
      done: totalExams > 0,
      title: "3. Dựng Ma trận 7991 / TT 27 & xuất hồ sơ Word",
      desc: "Điền nội dung trực tiếp trên khung dựng sẵn và tải file Word chuẩn A4.",
      badge: totalExams > 0 ? `${totalExams} hồ sơ` : "Dựng Ma trận →",
      href: "/exams/matrix",
      prefetch: false,
    },
  ];

  const completedSteps = onboardingSteps.filter((step) => step.done).length;

  return (
    <AppShell
      fullName={fullName}
      email={email}
      role={profile.role ?? "teacher"}
      plan={profile.plan}
      aiCredits={profile.ai_credits}
      activePath="/dashboard"
      pageTitle="Tổng quan"
    >
      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* CỘT CHÍNH (8/12): Bento Overview */}
          <div className="space-y-6 xl:col-span-8">
            {/* Morning Briefing Hero Card */}
            <section className="relative overflow-hidden rounded-2xl border border-zinc-900 bg-zinc-950 p-6 text-white shadow-sm sm:p-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-teal-500/20 blur-3xl"
              />
              <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-400">
                    Không gian làm việc giáo viên
                  </p>
                  <h1 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                    Xin chào, {fullName.trim() || email}
                  </h1>
                  <p className="mt-1.5 text-sm text-zinc-400">
                    {hasSchool
                      ? `Đơn vị công tác: ${schoolName}${teachingSummary ? ` · ${teachingSummary}` : ""}`
                      : teachingSummary
                        ? `Mặc định giảng dạy: ${teachingSummary}`
                        : "Cập nhật tên trường, khối, lớp và môn học bên phải để tự động điền khi soạn nháp Ma trận."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href="/exams/matrix"
                    prefetch={false}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-teal-400"
                  >
                    <Plus className="h-4 w-4" />
                    Dựng Ma trận mới
                  </Link>
                  <Link
                    href="/classes"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/15"
                  >
                    Quản lý lớp
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </section>

            {/* 4 Bento Metric Tiles */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="bento-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">
                    Lớp học
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    <Users className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-zinc-900">
                  {totalClasses}
                  {!isPro && (
                    <span className="ml-1 text-xs font-normal text-zinc-400">
                      / 1 (Free)
                    </span>
                  )}
                </p>
              </div>

              <div className="bento-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">
                    Hồ sơ Ma trận
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    <FileSpreadsheet className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-zinc-900">
                  {totalExams}
                </p>
              </div>

              <div className="bento-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">
                    Lượt AI còn lại
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                    <Sparkles className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-zinc-900">
                  {isAdmin ? "Vô hạn" : `${profile.ai_credits} lượt`}
                </p>
              </div>

              <div className="bento-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">
                    Trộn mã đề
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700">
                    <FileDown className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-xl font-bold tracking-tight text-zinc-900">
                  {isPro ? "4–12 mã sạch" : "2 mã (Free)"}
                </p>
              </div>
            </section>

            {/* Bắt đầu nhanh 3 bước */}
            <section className="bento-card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold tracking-tight text-zinc-900">
                    Bắt đầu nhanh trong 3 bước
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Thiết lập một lần, dùng xuyên suốt năm học
                  </p>
                </div>
                <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                  {completedSteps} / 3 hoàn thành
                </span>
              </div>

              <div className="space-y-2.5">
                {onboardingSteps.map((step) => (
                  <div
                    key={step.title}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                      step.done
                        ? "border-teal-200/80 bg-teal-50/40"
                        : "border-zinc-200/80 bg-[#f7f8fa]/70"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {step.done ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" />
                      ) : (
                        <Circle className="mt-0.5 h-5 w-5 shrink-0 text-zinc-300" />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-zinc-900">
                          {step.title}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {step.desc}
                        </p>
                      </div>
                    </div>

                    {step.focusFieldId ? (
                      <FocusProfileButton
                        fieldId={step.focusFieldId}
                        label={step.badge}
                      />
                    ) : step.href ? (
                      <Link
                        href={step.href}
                        prefetch={step.prefetch}
                        className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          step.done
                            ? "bg-teal-100 text-teal-800 hover:bg-teal-200/80"
                            : "bg-zinc-900 text-white hover:bg-zinc-800"
                        }`}
                      >
                        {step.badge}
                      </Link>
                    ) : (
                      <span
                        className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          step.done
                            ? "bg-teal-100 text-teal-800"
                            : "bg-zinc-200/70 text-zinc-600"
                        }`}
                      >
                        {step.badge}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Lớp học & Đề thi gần đây */}
            <section className="grid gap-4 md:grid-cols-2">
              <div className="bento-card p-5">
                <div className="mb-3.5 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                    <Users className="h-4 w-4 text-teal-600" />
                    Lớp học gần đây
                  </h2>
                  <Link
                    href="/classes"
                    className="text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline"
                  >
                    Xem tất cả →
                  </Link>
                </div>

                {recentClasses && recentClasses.length > 0 ? (
                  <ul className="space-y-2">
                    {(recentClasses as RecentClass[]).map((cls) => (
                      <li
                        key={cls.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-[#f7f8fa] px-3.5 py-2 transition hover:border-teal-200 hover:bg-teal-50/40"
                      >
                        <Link
                          href={`/classes?classId=${cls.id}`}
                          className="flex min-w-0 flex-1 items-center justify-between gap-2 py-0.5 text-sm"
                        >
                          <span className="truncate font-semibold text-zinc-900">
                            {cls.name}
                          </span>
                          <span className="shrink-0 text-xs text-zinc-500">
                            {cls.grade || cls.school_year || ""}
                          </span>
                        </Link>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Link
                            href={`/classes/${encodeURIComponent(cls.id)}/behavior`}
                            title={`Mở bảng sao thi đua lớp ${cls.name}`}
                            className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 transition hover:bg-amber-500 hover:text-white hover:ring-amber-500"
                          >
                            Chấm sao
                          </Link>
                          <Link
                            href={`/exams/matrix?classId=${encodeURIComponent(cls.id)}`}
                            prefetch={false}
                            title={`Soạn Ma trận cho lớp ${cls.name}`}
                            className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-700 ring-1 ring-zinc-200 transition hover:bg-teal-600 hover:text-white hover:ring-teal-600"
                          >
                            Soạn Ma trận
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="rounded-xl border border-dashed border-zinc-200 bg-[#f7f8fa] p-5 text-center">
                    <p className="text-xs text-zinc-500">
                      Chưa có lớp nào. Tạo lớp và import danh sách Excel chỉ mất
                      5 giây.
                    </p>
                    <Link
                      href="/classes"
                      className="mt-3 inline-flex items-center rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800"
                    >
                      + Tạo lớp đầu tiên
                    </Link>
                  </div>
                )}
              </div>

              <div className="bento-card p-5">
                <div className="mb-3.5 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                    <FileSpreadsheet className="h-4 w-4 text-teal-600" />
                    Hồ sơ Ma trận gần đây
                  </h2>
                  <Link
                    href="/exams"
                    className="text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline"
                  >
                    Xem tất cả →
                  </Link>
                </div>

                {recentExams && recentExams.length > 0 ? (
                  <ul className="space-y-2">
                    {(recentExams as RecentExam[]).map((exam) => {
                      const qCount = exam.exam_questions?.[0]?.count ?? 0;
                      return (
                        <li
                          key={exam.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-[#f7f8fa] px-3.5 py-2 transition hover:border-teal-200 hover:bg-teal-50/40"
                        >
                          <Link
                            href={`/exams/matrix?examId=${exam.id}`}
                            className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-sm"
                          >
                            <span className="truncate font-semibold text-zinc-900">
                              {exam.title}
                            </span>
                            <span className="shrink-0 rounded-md bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                              {exam.standard_type === "tt27"
                                ? "TT 27"
                                : "CV 7991"}
                            </span>
                            <span className="hidden shrink-0 text-[11px] text-zinc-500 sm:inline">
                              {qCount} câu
                            </span>
                          </Link>
                          <Link
                            href={`/exams/${exam.id}`}
                            title={`Mở ngân hàng câu hỏi & AI cho đề ${exam.title}`}
                            className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-700 ring-1 ring-zinc-200 transition hover:bg-zinc-900 hover:text-white hover:ring-zinc-900"
                          >
                            Câu hỏi &amp; AI
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="rounded-xl border border-dashed border-zinc-200 bg-[#f7f8fa] p-5 text-center">
                    <p className="text-xs text-zinc-500">
                      Chưa có hồ sơ nào. Sau khi bấm <strong>Lưu bản nháp</strong>{" "}
                      Ma trận, đề sẽ hiện tại đây kèm số câu hỏi và nút mở nhanh{" "}
                      <strong>Câu hỏi &amp; AI</strong>.
                    </p>
                    <Link
                      href="/exams/matrix"
                      prefetch={false}
                      className="mt-3 inline-flex items-center rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800"
                    >
                      + Dựng Ma trận đầu tiên
                    </Link>
                  </div>
                )}
              </div>
            </section>

            {/* Phân hệ tương tác & báo cáo phụ huynh */}
            <section className="grid gap-4 sm:grid-cols-2">
              <Link
                href="/exams"
                className="bento-card flex items-start gap-3.5 p-4 transition hover:border-orange-200 hover:bg-orange-50/30"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-zinc-900">
                    Game Live QR, Tivi &amp; Thi Online
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                    Mở bộ câu hỏi để chiếu Tivi kèm vòng quay, mở phòng Game
                    Live QR hoặc giao bài thi Online tự chấm.
                  </p>
                </div>
              </Link>

              <Link
                href="/reports"
                className="bento-card flex items-start gap-3.5 p-4 transition hover:border-teal-200 hover:bg-teal-50/30"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-zinc-900">
                    Bảng sao Thi đua &amp; Phiếu Zalo
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                    Tổng hợp sao thi đua + điểm thi, nhờ AI gợi ý lời nhận xét
                    và sao chép/tạo link gửi Zalo phụ huynh.
                  </p>
                </div>
              </Link>
            </section>
          </div>

          {/* CỘT PHỤ (4/12): Hồ sơ, Tra cứu CV 7991 & Quyền lợi gói */}
          <div className="space-y-6 xl:col-span-4">
            <section id="profile-settings" className="bento-card p-5">
              <h2 className="mb-3.5 text-base font-bold tracking-tight text-zinc-900">
                Thông tin Giáo viên &amp; Đơn vị
              </h2>
              <ProfileForm
                key={profile.id}
                userId={profile.id}
                initialFullName={fullName}
                initialSchoolName={schoolName}
                email={email}
                initialDefaults={teachingDefaults}
                classes={allClasses.map((cls) => ({
                  id: cls.id,
                  name: cls.name,
                  grade: cls.grade,
                }))}
              />
            </section>

            <StandardQuickRefCard
              key={recommendedStandard}
              initialStandard={recommendedStandard}
            />

            <section className="bento-card p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                  <Crown className="h-4 w-4 text-orange-500" />
                  Quyền lợi gói đang dùng
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isAdmin || isBeta
                      ? "bg-teal-50 text-teal-800"
                      : isPro
                        ? "bg-zinc-900 text-white"
                        : "bg-zinc-100 text-zinc-700"
                  }`}
                >
                  {isAdmin
                    ? "Admin"
                    : profile.plan === "pro"
                      ? "Pro"
                      : isBeta
                        ? "Beta Full"
                        : "Miễn phí"}
                </span>
              </div>

              <ul className="mt-3 space-y-2 text-xs text-zinc-600">
                <li>
                  • Số lớp học:{" "}
                  <strong className="text-zinc-900">
                    {isPro
                      ? "Không giới hạn (60 HS/lớp)"
                      : "Tối đa 1 lớp / 20 HS"}
                  </strong>
                </li>
                <li>
                  • Trộn đề Word:{" "}
                  <strong className="text-zinc-900">
                    {isPro ? "4–12 mã đề sạch" : "Tối đa 2 mã (có watermark)"}
                  </strong>
                </li>
                <li>
                  • Phòng Game Live:{" "}
                  <strong className="text-zinc-900">
                    {isPro ? "Tối đa 60 học sinh" : "Tối đa 15 học sinh"}
                  </strong>
                </li>
                <li>
                  • Lượt AI còn lại:{" "}
                  <strong className="text-orange-700">
                    {isAdmin ? "Không giới hạn" : `${profile.ai_credits} lượt`}
                  </strong>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </main>
    </AppShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang tải bảng điều khiển LớpHọcSố...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
