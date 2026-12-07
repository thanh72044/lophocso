import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/layout/AppHeader";
import { ProfileForm } from "@/components/dashboard/ProfileForm";
import { hasProAccess, isAdminUser } from "@/lib/auth/permissions";
import {
  Users,
  FileSpreadsheet,
  Sparkles,
  FileDown,
  CheckCircle2,
  Circle,
  BookOpen,
  Gamepad2,
  Award,
  Crown,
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
    { data: recentClasses, count: classesCount },
    { data: recentExams, count: examsCount },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("classes")
      .select("id, name, grade, school_year", { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(4),
    supabase
      .from("exams")
      .select("id, title, subject, grade, standard_type", { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(4),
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
    export_credits: 3,
  };

  const fullName = profile.full_name ?? "";
  const schoolName = profile.school_name ?? "";
  const email = profile.email ?? user.email ?? "";
  const isAdmin = isAdminUser(profile);
  const isPro = hasProAccess(profile);

  const totalClasses = classesCount ?? 0;
  const totalExams = examsCount ?? 0;
  const hasSchool = schoolName.trim().length > 0;

  const onboardingSteps = [
    {
      done: hasSchool,
      title: "1. Cập nhật Tên giáo viên & Tên trường",
      desc: "Tự động điền sẵn vào khung tiêu đề khi xuất đề kiểm tra Word (.docx).",
      badge: hasSchool ? "Đã xong" : "Làm ngay bên phải",
    },
    {
      done: totalClasses > 0,
      title: "2. Tạo lớp học & dán danh sách học sinh",
      desc: "Copy cột họ tên từ Excel dán vào 5 giây, chia Tổ để quay số gọi tên.",
      badge: totalClasses > 0 ? `${totalClasses} lớp` : "Mở trang Lớp học →",
      href: "/classes",
    },
    {
      done: totalExams > 0,
      title: "3. Dựng Ma trận 7991/TT27 & trộn đề Word",
      desc: "Cân tròn 10 điểm tự động, nhờ AI sinh câu hỏi và xuất nhiều mã đề.",
      badge: totalExams > 0 ? `${totalExams} đề` : "Dựng Ma trận →",
      href: "/exams/matrix",
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AppHeader
        fullName={fullName}
        email={email}
        role={profile.role ?? "teacher"}
        plan={profile.plan}
        aiCredits={profile.ai_credits}
        activePath="/dashboard"
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* CỘT TRÁI (2/3): Tổng quan, thống kê, lộ trình & danh sách gần đây */}
          <div className="space-y-6 lg:col-span-2">
            {/* Banner chào mừng */}
            <section className="rounded-2xl border border-slate-200 bg-gradient-to-r from-indigo-600 to-indigo-500 p-6 text-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium tracking-wide text-indigo-100 uppercase">
                    Bảng điều khiển giáo viên
                  </p>
                  <h1 className="mt-1 text-2xl font-bold">
                    Xin chào, {fullName.trim() || email}
                  </h1>
                  <p className="mt-1 text-sm text-indigo-100">
                    {hasSchool
                      ? `Đơn vị công tác: ${schoolName}`
                      : "Cập nhật tên trường ở cột bên phải để tự động điền lên tiêu đề đề thi Word."}
                  </p>
                </div>
                <div className="rounded-xl bg-white/15 px-4 py-2.5 text-right backdrop-blur-xs">
                  <p className="text-xs text-indigo-100">Tài khoản hiện tại</p>
                  <p className="text-sm font-bold">
                    {isAdmin
                      ? "Admin • Full Access"
                      : isPro
                        ? "Gói Pro"
                        : "Gói Miễn phí"}
                  </p>
                </div>
              </div>
            </section>

            {/* 4 ô thống kê */}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">
                    Lớp học
                  </span>
                  <Users className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {totalClasses}
                  {!isPro && (
                    <span className="ml-1 text-xs font-normal text-slate-400">
                      / 1 (Free)
                    </span>
                  )}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">
                    Đề thi &amp; Ma trận
                  </span>
                  <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {totalExams}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">
                    Lượt AI còn lại
                  </span>
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-indigo-700">
                  {isAdmin ? "Không giới hạn" : `${profile.ai_credits} lượt`}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">
                    Trộn mã đề
                  </span>
                  <FileDown className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {isPro ? "4–12 mã sạch" : "2 mã (Free)"}
                </p>
              </div>
            </section>

            {/* Lộ trình bắt đầu nhanh */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Bắt đầu nhanh trong 3 bước
                </h2>
                <span className="text-xs text-slate-500">
                  {
                    onboardingSteps.filter((step) => step.done).length
                  }{" "}
                  / 3 hoàn thành
                </span>
              </div>
              <div className="space-y-3">
                {onboardingSteps.map((step) => (
                  <div
                    key={step.title}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${
                      step.done
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-slate-200 bg-slate-50/60"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {step.done ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {step.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {step.desc}
                        </p>
                      </div>
                    </div>
                    {step.href ? (
                      <Link
                        href={step.href}
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                          step.done
                            ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                            : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                        }`}
                      >
                        {step.badge}
                      </Link>
                    ) : (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          step.done
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200/80 text-slate-600"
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
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Users className="h-4 w-4 text-indigo-600" />
                    Lớp học gần đây
                  </h2>
                  <Link
                    href="/classes"
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
                  >
                    Quản lý lớp →
                  </Link>
                </div>

                {recentClasses && recentClasses.length > 0 ? (
                  <ul className="space-y-2">
                    {(recentClasses as RecentClass[]).map((cls) => (
                      <li key={cls.id}>
                        <Link
                          href={`/classes?classId=${cls.id}`}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-sm transition hover:border-indigo-200 hover:bg-indigo-50/40"
                        >
                          <span className="font-medium text-slate-800">
                            {cls.name}
                          </span>
                          <span className="text-xs text-slate-500">
                            {cls.grade || cls.school_year || ""}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center">
                    <p className="text-xs text-slate-500">
                      Chưa có lớp nào. Tạo lớp và dán danh sách từ Excel chỉ mất
                      5 giây.
                    </p>
                    <Link
                      href="/classes"
                      className="mt-2.5 inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                    >
                      + Tạo lớp học đầu tiên
                    </Link>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
                    Đề thi &amp; Ma trận gần đây
                  </h2>
                  <Link
                    href="/exams"
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
                  >
                    Quản lý đề →
                  </Link>
                </div>

                {recentExams && recentExams.length > 0 ? (
                  <ul className="space-y-2">
                    {(recentExams as RecentExam[]).map((exam) => (
                      <li key={exam.id}>
                        <Link
                          href={`/exams/matrix?examId=${exam.id}`}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-sm transition hover:border-indigo-200 hover:bg-indigo-50/40"
                        >
                          <span className="truncate font-medium text-slate-800">
                            {exam.title}
                          </span>
                          <span className="ml-2 shrink-0 rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                            {exam.standard_type.toUpperCase()}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center">
                    <p className="text-xs text-slate-500">
                      Chưa có đề thi nào. Dựng khung Ma trận &amp; Bản Đặc tả
                      tròn 10 điểm chỉ trong vài giây.
                    </p>
                    <Link
                      href="/exams/matrix"
                      className="mt-2.5 inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                    >
                      + Dựng Ma trận đầu tiên
                    </Link>
                  </div>
                )}
              </div>
            </section>

            {/* Các phân hệ tương tác sắp tới */}
            <section className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Game Live QR &amp; Vòng quay Tivi
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Giai đoạn 2: Dùng ngay bộ câu hỏi đã tạo để thi đấu trên lớp
                    hoặc giao bài tập online tự chấm.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Bảng sao Thi đua &amp; Phiếu Zalo
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Giai đoạn 3: Chấm sao phát biểu 1 chạm và xuất phiếu nhận
                    xét cá nhân hóa gửi phụ huynh.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* CỘT PHẢI (1/3): Hồ sơ giáo viên, Tra cứu CV 7991 & Quyền lợi gói */}
          <div className="space-y-6 lg:col-span-1">
            {/* Thông tin giáo viên */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3.5 text-base font-bold text-slate-900">
                Thông tin Giáo viên &amp; Đơn vị
              </h2>
              <ProfileForm
                userId={profile.id}
                initialFullName={fullName}
                initialSchoolName={schoolName}
                email={email}
              />
            </section>

            {/* Bảng tra cứu nhanh Chuẩn đề CV 7991 & TT27 */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <BookOpen className="h-4 w-4 text-indigo-600" />
                Ví dụ cấu trúc đề THCS / THPT
              </h2>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="font-medium text-slate-700">
                    I.1 Trắc nghiệm A/B/C/D
                  </span>
                  <span className="font-semibold text-indigo-700">
                    ~3,0 điểm
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="font-medium text-slate-700">
                    I.2 Đúng / Sai (4 nhận định a,b,c,d)
                  </span>
                  <span className="font-semibold text-indigo-700">
                    ~2,0 điểm
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="font-medium text-slate-700">
                    I.3 Trả lời ngắn
                  </span>
                  <span className="font-semibold text-indigo-700">
                    ~2,0 điểm
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="font-medium text-slate-700">II. Tự luận</span>
                  <span className="font-semibold text-indigo-700">
                    ~3,0 điểm
                  </span>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-xs text-indigo-950">
                <p className="font-semibold">
                  Ví dụ chấm lũy tiến khi câu tối đa 1 điểm:
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-1 text-[11px] text-indigo-800">
                  <span>• Đánh giá đúng 1 nhận định: 0,10 điểm</span>
                  <span>• Đánh giá đúng 2 nhận định: 0,25 điểm</span>
                  <span>• Đánh giá đúng 3 nhận định: 0,50 điểm</span>
                  <span>• Đánh giá đúng 4 nhận định: 1,00 điểm</span>
                </div>
                <p className="mt-2 text-[11px]">Chỉ dùng khi hướng dẫn áp dụng cho phép và giáo viên đã chọn cách chấm này; không mặc định cho mọi bài kiểm tra.</p>
              </div>
              <p className="mt-3 text-xs text-slate-600">Các mức 3–2–2–3 ở trên là mẫu tham khảo của sản phẩm, không phải cấu trúc bắt buộc cho mọi môn/lớp. Tiểu học dùng ba mức của TT27 và cấu hình riêng theo môn, lớp, thời điểm.</p>
            </section>

            {/* Thông tin gói cước */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Crown className="h-4 w-4 text-amber-500" />
                  Quyền lợi gói đang dùng
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isAdmin
                      ? "bg-emerald-100 text-emerald-800"
                      : isPro
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {isAdmin ? "Admin" : isPro ? "Pro" : "Miễn phí"}
                </span>
              </div>

              <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                <li>
                  • Số lớp học:{" "}
                  <strong className="text-slate-900">
                    {isPro ? "Không giới hạn (60 HS/lớp)" : "Tối đa 1 lớp / 20 HS"}
                  </strong>
                </li>
                <li>
                  • Trộn đề Word:{" "}
                  <strong className="text-slate-900">
                    {isPro ? "4–12 mã đề sạch" : "Tối đa 2 mã (có watermark)"}
                  </strong>
                </li>
                <li>
                  • Phòng Game Live:{" "}
                  <strong className="text-slate-900">
                    {isPro ? "Tối đa 60 học sinh" : "Tối đa 15 học sinh"}
                  </strong>
                </li>
                <li>
                  • Lượt AI còn lại:{" "}
                  <strong className="text-indigo-700">
                    {isAdmin ? "Không giới hạn" : `${profile.ai_credits} lượt`}
                  </strong>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Đang tải bảng điều khiển LớpHọcSố...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
