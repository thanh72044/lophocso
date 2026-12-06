import { Suspense } from "react";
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
  Lock,
  CheckCircle2,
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

async function DashboardContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profileData }, { count: classesCount }, { count: examsCount }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("classes").select("id", { count: "exact", head: true }),
      supabase.from("exams").select("id", { count: "exact", head: true }),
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

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8">
        {/* Banner chào mừng */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Xin chào, {fullName.trim() || email}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {schoolName.trim()
                  ? `Đơn vị: ${schoolName}`
                  : "Hãy cập nhật tên trường bên dưới để tự động điền lên tiêu đề đề thi Word."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đã kết nối Supabase Auth &amp; Database
              </span>
            </div>
          </div>
        </section>

        {/* Thống kê nhanh */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">
                Lớp học đang quản lý
              </span>
              <Users className="h-5 w-5 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {classesCount ?? 0}
              {!isPro && (
                <span className="ml-1 text-sm font-normal text-slate-400">
                  / 1 lớp (Free)
                </span>
              )}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">
                Đề thi &amp; Ma trận
              </span>
              <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {examsCount ?? 0}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">
                Lượt AI còn lại
              </span>
              <Sparkles className="h-5 w-5 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-indigo-700">
              {isAdmin ? "Không giới hạn" : `${profile.ai_credits} lượt`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">
                Giới hạn trộn đề
              </span>
              <FileDown className="h-5 w-5 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {isPro ? "4–12 mã sạch" : "2 mã (Free)"}
            </p>
          </div>
        </section>

        {/* Lộ trình các module MVP */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                1. Quản lý Lớp học &amp; Học sinh
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                <Lock className="h-3 w-3" />
                Bước 1.2
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Tạo lớp, chia Tổ 1–4 và dán nhanh danh sách học sinh từ Excel trong
              5 giây (gói Free tối đa 1 lớp / 20 học sinh).
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                2. Soạn Ma trận, Sinh câu hỏi &amp; Xuất Word
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                <Lock className="h-3 w-3" />
                Bước 1.3 – 1.5
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Dựng ma trận CV 7991 / TT27 tròn 10 điểm, nhờ AI sinh/đổi số câu
              hỏi và trộn đề xuất file `.docx` kèm bảng đáp án.
            </p>
          </div>
        </section>

        {/* Cập nhật hồ sơ giáo viên */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">
            Thông tin Giáo viên &amp; Đơn vị
          </h2>
          <ProfileForm
            userId={profile.id}
            initialFullName={fullName}
            initialSchoolName={schoolName}
            email={email}
          />
        </section>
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

