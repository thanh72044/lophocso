"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpenCheck,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Star,
  TrendingDown,
  TrendingUp,
  User,
} from "lucide-react";
import type {
  StudentBehaviorDigest,
  StudentExamDigest,
} from "@/lib/reports/parentReport";
import type { ReportClassRow } from "@/lib/reports/parentReportServer";

interface VerifiedParentReportPayload {
  classInfo: ReportClassRow;
  schoolName: string;
  teacherName: string;
  report: {
    studentName: string;
    teamName: string | null;
    behavior: StudentBehaviorDigest;
    exams: StudentExamDigest;
    savedComment: string;
    savedCommentAt: string | null;
  };
}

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

export function ParentClassLookup({
  status,
  classInfo,
  schoolName,
  teacherName,
  hasPhoneNumbers,
}: {
  status: "ok" | "not_found" | "locked";
  classInfo?: ReportClassRow;
  schoolName: string;
  teacherName: string;
  hasPhoneNumbers: boolean;
}) {
  const [studentName, setStudentName] = useState("");
  const [secret, setSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifiedData, setVerifiedData] =
    useState<VerifiedParentReportPayload | null>(null);

  if (status !== "ok" || !classInfo) {
    const title =
      status === "locked"
        ? "Cổng tra cứu tạm khóa"
        : "Không tìm thấy lớp học";
    const desc =
      status === "locked"
        ? "Cổng tra cứu phiếu điện tử hiện đang tạm khóa theo gói tài khoản của giáo viên. Quý phụ huynh vui lòng liên hệ trực tiếp giáo viên."
        : "Đường link tra cứu phiếu nhận xét không đúng hoặc lớp học không còn tồn tại.";

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-zinc-900">{title}</h1>
          <p className="mt-1.5 text-sm leading-6 text-zinc-500">{desc}</p>
        </div>
      </div>
    );
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!classInfo || loading) return;
    setErrorMsg(null);

    if (studentName.trim().length < 2) {
      setErrorMsg("Quý phụ huynh vui lòng nhập đầy đủ Họ và tên của con.");
      return;
    }
    if (secret.trim().length < 4) {
      setErrorMsg(
        "Vui lòng nhập tối thiểu 4 số cuối SĐT phụ huynh hoặc Mã PIN 6 ký tự."
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/parent/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId: classInfo.id,
          studentName: studentName.trim(),
          secret: secret.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as
        | (VerifiedParentReportPayload & { error?: undefined })
        | { error?: string };

      if (!res.ok || !("report" in data)) {
        setErrorMsg(
          ("error" in data && data.error) ||
            "Thông tin chưa khớp. Vui lòng kiểm tra lại Họ tên con và SĐT/Mã PIN."
        );
        return;
      }

      setVerifiedData(data);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      setErrorMsg("Mất kết nối mạng. Quý phụ huynh vui lòng thử lại!");
    } finally {
      setLoading(false);
    }
  }

  // Màn hình phiếu nhận xét sau khi xác thực thành công
  if (verifiedData) {
    const { report } = verifiedData;
    return (
      <div className="min-h-screen bg-gradient-to-b from-teal-50/70 via-[#f7f8fa] to-[#f7f8fa] px-4 py-8 sm:px-6">
        <main className="mx-auto max-w-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <button
              type="button"
              onClick={() => {
                setVerifiedData(null);
                setSecret("");
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 shadow-2xs transition hover:bg-zinc-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Tra cứu học sinh khác
            </button>
            {report.savedCommentAt && (
              <span>Cập nhật: {formatDateVi(report.savedCommentAt)}</span>
            )}
          </div>

          <article className="overflow-hidden rounded-3xl border border-teal-200/80 bg-white shadow-sm">
            <div className="bg-gradient-to-r from-teal-700 to-teal-600 px-6 py-6 text-white">
              <p className="text-[11px] font-bold uppercase tracking-widest text-teal-100">
                {verifiedData.schoolName || "PHIẾU NHẬN XÉT HỌC TẬP & THI ĐUA"}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
                {report.studentName}
              </h1>
              <p className="mt-1 text-xs font-medium text-teal-100">
                Lớp {verifiedData.classInfo.name}
                {report.teamName ? ` · ${report.teamName}` : ""}
                {verifiedData.classInfo.grade
                  ? ` · ${verifiedData.classInfo.grade}`
                  : ""}
                {verifiedData.classInfo.school_year
                  ? ` · ${verifiedData.classInfo.school_year}`
                  : ""}
              </p>
            </div>

            <div className="space-y-6 p-6">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <p className="text-xs font-semibold text-amber-800">
                    Điểm sao thi đua
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-amber-950">
                    <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
                    {report.behavior.totalStars}
                  </p>
                  <p className="mt-0.5 text-[11px] text-amber-800/80">
                    +{report.behavior.positiveStars} khen · -
                    {report.behavior.negativeStars} nhắc
                  </p>
                </div>

                <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
                  <p className="text-xs font-semibold text-teal-800">
                    Điểm kiểm tra TB
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-teal-950">
                    {report.exams.averageScore !== null
                      ? `${report.exams.averageScore.toFixed(2).replace(".", ",")}/10`
                      : "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-teal-800/80">
                    {report.exams.count} bài (Online &amp; Giấy)
                  </p>
                </div>

                <div className="rounded-2xl border border-zinc-200 bg-[#f7f8fa] p-4">
                  <p className="text-xs font-semibold text-zinc-600">
                    Lượt ghi nhận lớp
                  </p>
                  <div className="mt-1.5 flex items-center gap-3 text-lg font-extrabold">
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <TrendingUp className="h-4 w-4" />
                      {report.behavior.positiveCount}
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-600">
                      <TrendingDown className="h-4 w-4" />
                      {report.behavior.negativeCount}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Khen thưởng / Nhắc nhở
                  </p>
                </div>
              </div>

              <section className="rounded-2xl border border-teal-200 bg-teal-50/40 p-5">
                <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-800">
                  <Award className="h-4 w-4 text-teal-600" />
                  Lời nhận xét của Giáo viên
                </h2>
                <p className="mt-2.5 whitespace-pre-wrap text-sm leading-7 text-zinc-800">
                  {report.savedComment ||
                    "Giáo viên đang cập nhật lời nhận xét chi tiết cho đợt này."}
                </p>
                {verifiedData.teacherName && (
                  <p className="mt-3 text-right text-xs font-bold text-teal-900">
                    — Giáo viên {verifiedData.teacherName}
                  </p>
                )}
              </section>

              <section>
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-zinc-900">
                  <FileCheck2 className="h-4 w-4 text-teal-600" />
                  Kết quả kiểm tra gần đây ({report.exams.count})
                </h2>
                {report.exams.recentSubmissions.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-zinc-200 bg-[#f7f8fa] px-4 py-4 text-xs text-zinc-500">
                    Chưa có bài kiểm tra Online hoặc thi giấy nào được ghi nhận.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {report.exams.recentSubmissions.map((sub) => {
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

              <section>
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-zinc-900">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                  Nhật ký khen thưởng &amp; nhắc nhở trên lớp
                </h2>
                {report.behavior.recentLogs.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-zinc-200 bg-[#f7f8fa] px-4 py-4 text-xs text-zinc-500">
                    Chưa có lượt chấm sao nào trong kỳ này.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {report.behavior.recentLogs.map((log) => (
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

  // Màn hình cổng tra cứu bảo mật 2 yếu tố (KHÔNG lộ bất kỳ danh sách học sinh hay điểm nào)
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-teal-50/70 via-[#f7f8fa] to-[#f7f8fa] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-teal-200/80 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-700">
          <BookOpenCheck className="h-4 w-4" />
          {schoolName || "LớpHọcSố · Cổng Phụ huynh"}
        </div>

        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-zinc-900">
          Tra cứu Phiếu nhận xét — Lớp {classInfo.name}
        </h1>
        <p className="mt-1 text-xs text-zinc-500">
          {[
            classInfo.grade,
            classInfo.school_year,
            teacherName ? `GV ${teacherName}` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs leading-5 text-emerald-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            <strong>Bảo mật riêng tư:</strong> Chỉ phụ huynh nhập đúng{" "}
            <strong>Họ tên con</strong> và{" "}
            <strong>
              {hasPhoneNumbers
                ? "SĐT Phụ huynh (hoặc Mã PIN riêng)"
                : "Mã PIN 6 ký tự riêng"}
            </strong>{" "}
            mới mở xem được phiếu.
          </span>
        </div>

        <form onSubmit={handleLookup} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="lookup-student-name"
              className="block text-xs font-bold text-zinc-700"
            >
              Họ và tên học sinh <span className="text-rose-500">*</span>
            </label>
            <div className="relative mt-1.5">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                id="lookup-student-name"
                type="text"
                required
                autoComplete="off"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Ví dụ: Nguyễn Minh Anh"
                className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-zinc-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="lookup-secret"
              className="block text-xs font-bold text-zinc-700"
            >
              {hasPhoneNumbers
                ? "4 số cuối SĐT Phụ huynh (hoặc Mã PIN 6 ký tự)"
                : "Mã PIN 6 ký tự riêng (hoặc SĐT Phụ huynh)"}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <div className="relative mt-1.5">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                id="lookup-secret"
                type={showSecret ? "text" : "password"}
                required
                autoComplete="off"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder={
                  hasPhoneNumbers
                    ? "VD: 1234 hoặc 09xxxxxxxx hoặc X9Y8Z7"
                    : "VD: X9Y8Z7"
                }
                className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white py-2.5 pr-11 pl-10 text-sm font-semibold text-zinc-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
              />
              <button
                type="button"
                onClick={() => setShowSecret((prev) => !prev)}
                aria-label={showSecret ? "Ẩn mã xác thực" : "Hiện mã xác thực"}
                className="absolute top-1/2 right-2.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                {showSecret ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            {loading ? "Đang xác thực..." : "Xem phiếu nhận xét của con"}
          </button>
        </form>
      </div>
    </div>
  );
}

