import { Suspense } from "react";
import { connection } from "next/server";
import {
  Award,
  BookOpenCheck,
  FileCheck2,
  Lock,
  Star,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadPublicParentReport } from "@/lib/reports/parentReportServer";

const SHARE_CODE_RE = /^[a-zA-Z0-9_-]{6,32}$/;

function formatDateVi(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

async function ParentReportLoader({
  params,
}: {
  params: Promise<{ shareCode: string }>;
}) {
  await connection();
  const { shareCode: rawCode } = await params;
  const shareCode = (rawCode ?? "").trim();

  if (!SHARE_CODE_RE.test(shareCode)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-zinc-900">
            Không tìm thấy phiếu liên lạc
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            Đường link phiếu báo cáo không hợp lệ hoặc đã hết hạn. Quý phụ huynh
            vui lòng kiểm tra lại link thầy cô gửi qua Zalo.
          </p>
        </div>
      </div>
    );
  }

  const admin = createAdminClient();
  const result = await loadPublicParentReport(admin, shareCode);

  if (result.status === "not_found") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-zinc-900">
            Không tìm thấy phiếu liên lạc
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            Hồ sơ học sinh này không còn tồn tại hoặc link đã thay đổi.
          </p>
        </div>
      </div>
    );
  }

  if (result.status === "locked") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-zinc-900">
            Phiếu điện tử đang tạm khóa
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            Link xem phiếu báo cáo trực tuyến hiện đang tạm khóa theo gói tài
            khoản của giáo viên. Quý phụ huynh vui lòng liên hệ trực tiếp giáo
            viên phụ trách.
          </p>
        </div>
      </div>
    );
  }

  const { classInfo, teacherName, schoolName, bundle } = result;

  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50/70 via-[#f7f8fa] to-[#f7f8fa] px-4 py-8 sm:px-6">
      <main className="mx-auto max-w-2xl space-y-5">
        {/* Header thương hiệu + nhà trường */}
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <span className="inline-flex items-center gap-1.5 font-bold text-teal-800">
            <BookOpenCheck className="h-4 w-4 text-teal-600" />
            LớpHọcSố · Phiếu liên lạc Phụ huynh
          </span>
          {bundle.savedCommentAt && (
            <span>Cập nhật: {formatDateVi(bundle.savedCommentAt)}</span>
          )}
        </div>

        {/* Thẻ phiếu chính */}
        <article className="overflow-hidden rounded-3xl border border-teal-200/80 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-teal-700 to-teal-600 px-6 py-6 text-white">
            <p className="text-[11px] font-bold uppercase tracking-widest text-teal-100">
              {schoolName || "PHIẾU NHẬN XÉT HỌC TẬP & THI ĐUA"}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
              {bundle.student.full_name}
            </h1>
            <p className="mt-1 text-xs font-medium text-teal-100">
              Lớp {classInfo.name}
              {bundle.student.team_name ? ` · ${bundle.student.team_name}` : ""}
              {classInfo.grade ? ` · ${classInfo.grade}` : ""}
              {classInfo.school_year ? ` · ${classInfo.school_year}` : ""}
            </p>
          </div>

          <div className="space-y-6 p-6">
            {/* 3 ô tổng hợp */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                <p className="text-xs font-semibold text-amber-800">
                  Điểm sao thi đua
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-amber-950">
                  <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
                  {bundle.behavior.totalStars}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-800/80">
                  +{bundle.behavior.positiveStars} khen · -
                  {bundle.behavior.negativeStars} nhắc
                </p>
              </div>

              <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
                <p className="text-xs font-semibold text-teal-800">
                  Điểm kiểm tra TB
                </p>
                <p className="mt-1 text-2xl font-extrabold text-teal-950">
                  {bundle.exams.averageScore !== null
                    ? `${bundle.exams.averageScore.toFixed(2).replace(".", ",")}/10`
                    : "—"}
                </p>
                <p className="mt-0.5 text-[11px] text-teal-800/80">
                  {bundle.exams.count} bài (Online &amp; Giấy)
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-[#f7f8fa] p-4">
                <p className="text-xs font-semibold text-zinc-600">
                  Lượt ghi nhận lớp
                </p>
                <div className="mt-1.5 flex items-center gap-3 text-lg font-extrabold">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <TrendingUp className="h-4 w-4" />
                    {bundle.behavior.positiveCount}
                  </span>
                  <span className="inline-flex items-center gap-1 text-rose-600">
                    <TrendingDown className="h-4 w-4" />
                    {bundle.behavior.negativeCount}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Khen thưởng / Nhắc nhở
                </p>
              </div>
            </div>

            {/* Lời nhận xét của Giáo viên */}
            <section className="rounded-2xl border border-teal-200 bg-teal-50/40 p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-800">
                <Award className="h-4 w-4 text-teal-600" />
                Lời nhận xét của Giáo viên
              </h2>
              <p className="mt-2.5 whitespace-pre-wrap text-sm leading-7 text-zinc-800">
                {bundle.savedComment ||
                  "Giáo viên đang cập nhật lời nhận xét chi tiết cho đợt này. Quý phụ huynh có thể xem điểm kiểm tra và sao thi đua của em ở phía dưới."}
              </p>
              {teacherName && (
                <p className="mt-3 text-right text-xs font-bold text-teal-900">
                  — Giáo viên {teacherName}
                </p>
              )}
            </section>

            {/* Kết quả kiểm tra Online */}
            <section>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-zinc-900">
                <FileCheck2 className="h-4 w-4 text-teal-600" />
                Kết quả kiểm tra gần đây ({bundle.exams.count})
              </h2>
              {bundle.exams.recentSubmissions.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-zinc-200 bg-[#f7f8fa] px-4 py-4 text-xs text-zinc-500">
                  Chưa có bài kiểm tra Online hoặc thi giấy nào được ghi nhận.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {bundle.exams.recentSubmissions.map((sub) => {
                    const isPaper = sub.mode === "paper_exam";
                    return (
                      <li
                        key={sub.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-100 bg-[#f7f8fa] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                isPaper
                                  ? "bg-indigo-50 text-indigo-700"
                                  : "bg-teal-50 text-teal-800"
                              }`}
                            >
                              {isPaper ? "Thi giấy" : "Thi Online"}
                            </span>
                            <p className="truncate text-sm font-bold text-zinc-900">
                              {sub.exam_title}
                            </p>
                          </div>
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            {formatDateVi(sub.submitted_at)}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-teal-100 px-3 py-1 text-sm font-extrabold text-teal-900">
                          {Number(sub.score).toFixed(2).replace(".", ",")}đ
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Nhật ký sao thi đua trên lớp */}
            <section>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-zinc-900">
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                Nhật ký khen thưởng &amp; nhắc nhở trên lớp
              </h2>
              {bundle.behavior.recentLogs.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-zinc-200 bg-[#f7f8fa] px-4 py-4 text-xs text-zinc-500">
                  Chưa có lượt chấm sao nào trong kỳ này.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {bundle.behavior.recentLogs.map((log) => (
                    <li
                      key={log.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-100 bg-[#f7f8fa] px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-800">
                          {log.reason}
                        </p>
                        <p className="text-[10px] text-zinc-400">
                          {formatDateVi(log.created_at)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 font-extrabold ${
                          log.points > 0
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {log.points > 0 ? `+${log.points}` : log.points} sao
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </article>
      </main>
    </div>
  );
}

export default function PublicParentReportPage({
  params,
}: {
  params: Promise<{ shareCode: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang mở phiếu nhận xét học tập...
        </div>
      }
    >
      <ParentReportLoader params={params} />
    </Suspense>
  );
}

