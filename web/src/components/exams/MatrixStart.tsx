"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Copy,
  FileText,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  MATRIX_TEMPLATES,
  createFormDraft,
  createTemplateDraft,
  createStructureDraft,
  type MatrixDraft,
} from "@/lib/exams/matrixTemplates";
import {
  ASSESSMENT_PERIOD_LABELS,
  type AssessmentPeriod,
} from "@/lib/exams/matrix";
import {
  getGradeNumber,
  getPrimaryPeriodicSubjects,
} from "@/lib/exams/assessmentRules";
import { STANDARD_SUBJECTS } from "@/lib/constants/subjects";
import {
  applyTeachingDefaultsToDraft,
  formatTeachingDefaultsSummary,
  getAvailableGradesFromClasses,
  getRecommendedStandard,
  hasTeachingDefaults,
  type TeacherClassOption,
  type TeacherTeachingDefaults,
} from "@/lib/profile/teachingDefaults";

export function MatrixStart({
  onStart,
  onAdvanced,
  teachingDefaults,
  classes = [],
}: {
  onStart: (draft: MatrixDraft) => void;
  onAdvanced: () => void;
  teachingDefaults?: TeacherTeachingDefaults;
  classes?: readonly TeacherClassOption[];
}) {
  const hasDefaults = hasTeachingDefaults(teachingDefaults);
  const recommendedStandard = getRecommendedStandard(teachingDefaults);
  const defaultsSummary = formatTeachingDefaultsSummary(teachingDefaults);
  const classStructureGrades = getAvailableGradesFromClasses(classes).filter(
    (item) => {
      const n = getGradeNumber(item);
      return n >= 1 && n <= 12;
    }
  );
  const structureGrades =
    classStructureGrades.length > 0
      ? classStructureGrades
      : Array.from({ length: 12 }, (_, i) => `Lớp ${i + 1}`);

  const initialStructureGrade = (() => {
    const num = getGradeNumber(teachingDefaults?.defaultGrade ?? "");
    if (
      num >= 1 &&
      num <= 12 &&
      structureGrades.includes(teachingDefaults!.defaultGrade)
    ) {
      return teachingDefaults!.defaultGrade;
    }
    return structureGrades[0] ?? "Lớp 4";
  })();
  const initialPrimary = getPrimaryPeriodicSubjects(initialStructureGrade);
  const initialSubjects = initialPrimary.length
    ? initialPrimary
    : STANDARD_SUBJECTS.filter((item) => !item.includes("Tiểu học"));
  const initialStructureSubject =
    teachingDefaults?.defaultSubject &&
    initialSubjects.includes(teachingDefaults.defaultSubject)
      ? teachingDefaults.defaultSubject
      : initialSubjects[0] ?? "Toán";

  const [stage, setStage] = useState("Tất cả");
  const [grade, setGrade] = useState(initialStructureGrade);
  const [subject, setSubject] = useState(initialStructureSubject);
  const [period, setPeriod] = useState<AssessmentPeriod>("endterm_1");
  const [duration, setDuration] = useState(
    getGradeNumber(initialStructureGrade) <= 5 ? 40 : 45
  );
  const [scope, setScope] = useState("");
  const [error, setError] = useState("");
  const primarySubjects = getPrimaryPeriodicSubjects(grade);
  const subjects = primarySubjects.length
    ? primarySubjects
    : STANDARD_SUBJECTS.filter((item) => !item.includes("Tiểu học"));
  const fieldClass = "desk-field";

  function buildStructure(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (!subjects.includes(subject)) {
      setError("Chọn lại môn phù hợp với khối lớp.");
      return;
    }
    try {
      onStart(
        createStructureDraft({
          grade,
          subject,
          period,
          durationMinutes: duration,
          scope,
        })
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không tạo được bản nháp."
      );
    }
  }

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-7">
      <Link
        href="/exams"
        className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-zinc-600 transition hover:text-zinc-900"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Danh sách đã lưu
      </Link>

      {/* Bento Hero Dark-Charcoal + Teal */}
      <section className="relative grid overflow-hidden rounded-2xl border border-zinc-900 bg-zinc-950 text-white shadow-sm lg:grid-cols-[1fr_290px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/3 h-64 w-64 rounded-full bg-teal-500/20 blur-3xl"
        />
        <div className="relative p-6 sm:p-9">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-400">
            Hồ sơ kiểm tra · Khung dựng sẵn
          </p>
          <h1 className="mt-3 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            Khung có sẵn — thầy cô chỉ điền nội dung
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
            Không cần kẻ lại bảng. Mở khung theo cấp học, điền Ma trận &amp; Bản
            đặc tả ngay trên tài liệu rồi tải bản Word A4 về chỉnh tiếp.
          </p>
          <ol
            className="mt-6 flex flex-wrap gap-3 border-t border-white/10 pt-5 text-xs font-medium text-zinc-200"
            aria-label="Các bước tạo ma trận"
          >
            {["Mở khung", "Điền nội dung", "Tải Word"].map((text, index) => (
              <li
                key={text}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5"
              >
                <span className="font-mono text-[11px] font-bold text-teal-400">
                  0{index + 1}
                </span>
                {text}
              </li>
            ))}
          </ol>
        </div>

        <aside className="relative flex flex-col justify-between border-t border-white/10 bg-white/[0.04] p-6 lg:border-t-0 lg:border-l lg:p-7">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-300">
            <FileText aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="mt-4">
            <p className="text-lg font-bold tracking-tight">
              Tập trung vào bài dạy.
            </p>
            <p className="mt-2 text-xs leading-5 text-zinc-400">
              Tiêu đề, hai bảng và khung ký đã có sẵn. Sửa cách trình bày riêng
              khi cần.
            </p>
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 border-t border-white/10 pt-4 text-xs font-semibold text-teal-300">
            <Sparkles className="h-3.5 w-3.5" />
            Không dùng AI · Không trừ lượt
          </p>
        </aside>
      </section>

      {/* Liên kết nhanh từ Hồ sơ giáo viên */}
      {hasDefaults && (
        <section
          aria-label="Hồ sơ giảng dạy đang liên kết"
          className="bento-card flex flex-wrap items-center justify-between gap-4 border-teal-200/80 bg-teal-50/40 p-4 sm:px-5"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
              Liên kết từ hồ sơ giáo viên
            </p>
            <p className="mt-0.5 text-sm font-bold text-zinc-900">
              {defaultsSummary}
            </p>
            <p className="mt-0.5 text-xs text-zinc-600">
              Bản nháp mới cùng cấp học sẽ tự điền sẵn Khối, Lớp &amp; Môn học —
              không cần chọn lại mỗi lần soạn.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onStart(
                  applyTeachingDefaultsToDraft(
                    createFormDraft(recommendedStandard),
                    teachingDefaults
                  )
                )
              }
              className="desk-button desk-button-primary text-xs"
            >
              Mở nháp ngay theo hồ sơ
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
            <Link
              href="/dashboard#profile-settings"
              className="desk-button text-xs"
            >
              Đổi mặc định
            </Link>
          </div>
        </section>
      )}

      {/* Chọn cấp học (Bento 2 cột) */}
      <section aria-label="Mở khung trống cho mọi môn" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold tracking-tight text-zinc-900">
            Thầy cô đang soạn cho cấp nào?
          </h2>
          <span className="text-xs font-medium text-zinc-500">
            Mở ngay, không cần cấu hình trước
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {(["cv7991", "tt27"] as const).map((standard, index) => (
            <article
              key={standard}
              className="bento-card-hover flex min-w-0 flex-col p-6"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-[11px] font-semibold text-teal-800">
                    {standard === "tt27"
                      ? "Thông tư 27 · Mức 1–2–3"
                      : "Công văn 7991 · Biết–Hiểu–Vận dụng"}
                  </span>
                  {hasDefaults && recommendedStandard === standard && (
                    <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      Khớp hồ sơ
                    </span>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  className="font-mono text-sm font-bold text-zinc-300"
                >
                  0{index + 1}
                </span>
              </div>
              <h3 className="mt-4 text-xl font-bold tracking-tight text-zinc-900">
                {standard === "tt27" ? "Khung Tiểu học" : "Khung THCS / THPT"}
              </h3>
              <p className="mt-2 mb-6 text-sm leading-6 text-zinc-600">
                {standard === "tt27"
                  ? "Mức 1–2–3 theo TT27; bố cục do sản phẩm cung cấp, không ép một mẫu chung."
                  : "Khung tham khảo phụ lục CV7991; THCS đối chiếu hướng dẫn của đơn vị."}{" "}
                Nội dung chuyên môn để trống, số câu/điểm có gợi ý để sửa.
              </p>
              <button
                type="button"
                onClick={() =>
                  onStart(
                    applyTeachingDefaultsToDraft(
                      createFormDraft(standard),
                      teachingDefaults
                    )
                  )
                }
                className="desk-button desk-button-primary mt-auto w-full justify-between"
              >
                {standard === "tt27"
                  ? "Mở khung Tiểu học"
                  : "Mở khung THCS / THPT"}
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </article>
          ))}
        </div>
      </section>

      {/* Lối tắt phụ 2 Bento tiles */}
      <div className="grid gap-4 md:grid-cols-2">
        <Link
          href="/exams"
          className="bento-card-hover group flex items-start gap-4 p-5"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <Copy aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-zinc-900 group-hover:text-teal-700">
              Dùng lại bản đã lưu
            </h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Chọn “Tạo bản sao” để giữ cấu trúc và nội dung cũ, không ghi đè
              bản gốc.
            </p>
          </div>
        </Link>

        <button
          type="button"
          onClick={onAdvanced}
          className="bento-card-hover group flex items-start gap-4 p-5 text-left"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700">
            <SlidersHorizontal aria-hidden="true" className="h-5 w-5" />
          </span>
          <span>
            <span className="text-sm font-bold text-zinc-900 group-hover:text-teal-700">
              Tự cấu hình chi tiết
            </span>
            <span className="mt-1 block text-xs leading-5 text-zinc-500">
              Bộ dựng đầy đủ để chỉnh dạng câu, mức độ và điểm thành phần theo
              yêu cầu riêng.
            </span>
          </span>
        </button>
      </div>

      <details className="desk-fold">
        <summary className="cursor-pointer text-sm font-bold text-zinc-900">
          Xem ví dụ đã điền nội dung (Toán 4 / 8 / 10)
        </summary>
        <section
          aria-labelledby="template-library-title"
          className="mt-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="template-library-title"
              className="text-base font-bold text-zinc-900"
            >
              Thử một mẫu có sẵn
            </h2>
            <div className="flex flex-wrap gap-1" aria-label="Lọc cấp học">
              {["Tất cả", "Tiểu học", "THCS", "THPT"].map((item) => (
                <button
                  type="button"
                  key={item}
                  aria-pressed={stage === item}
                  onClick={() => setStage(item)}
                  className="desk-mode text-xs"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs leading-5 text-zinc-500">
            Hiện có 3 mẫu Toán để thử trải nghiệm, chưa phải thư viện đủ mọi
            môn/lớp hay mẫu chuyên môn đã thẩm định. Đổi môn hoặc phạm vi khác:
            dùng cấu trúc bên dưới hoặc bản đã lưu.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            {MATRIX_TEMPLATES.filter(
              (item) => stage === "Tất cả" || stage === item.stage
            ).map((template) => (
              <article
                key={template.id}
                className="flex flex-col rounded-xl border border-zinc-200 bg-[#f7f8fa]/60 p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                    {template.stage} · {template.grade}
                  </span>
                  <BookOpen
                    aria-hidden="true"
                    className="h-4 w-4 text-teal-600"
                  />
                </div>
                <h3 className="mt-3 text-sm font-bold text-zinc-900">
                  {template.name}
                </h3>
                <p className="mt-1.5 text-xs leading-5 text-zinc-500">
                  {template.description}
                </p>
                <ul className="my-3.5 space-y-1.5 text-xs text-zinc-700">
                  {template.topics.map((row) => (
                    <li key={row.topic}>• {row.topic}</li>
                  ))}
                </ul>
                <span className="mb-3.5 text-[11px] text-zinc-500">
                  Nội dung minh họa · Cần duyệt chuyên môn
                </span>
                <button
                  type="button"
                  onClick={() => onStart(createTemplateDraft(template.id))}
                  className="desk-button mt-auto text-xs"
                >
                  Dùng mẫu này
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </article>
            ))}
          </div>
        </section>
      </details>

      <details className="desk-fold">
        <summary className="cursor-pointer text-sm font-bold text-zinc-900">
          Chưa có mẫu phù hợp? Tạo cấu trúc theo phạm vi của tôi
        </summary>
        <p className="mt-2.5 text-xs leading-5 text-zinc-500">
          Tự chia số câu/điểm của cấu trúc tham khảo, không sinh câu hỏi hoặc tự
          viết yêu cầu cần đạt. Giáo viên bổ sung yêu cầu thực tế ở bước chỉnh
          nội dung.
        </p>
        <form onSubmit={buildStructure} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-zinc-700">
              Khối lớp
              <select
                value={grade}
                onChange={(e) => {
                  setGrade(e.target.value);
                  setSubject("Toán");
                }}
                className={fieldClass}
              >
                {structureGrades.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-zinc-700">
              Môn học
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={fieldClass}
              >
                {subjects.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-zinc-700">
              Thời điểm
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as AssessmentPeriod)}
                className={fieldClass}
              >
                {Object.entries(ASSESSMENT_PERIOD_LABELS)
                  .filter(([value]) => value)
                  .map(([value, text]) => (
                    <option key={value} value={value}>
                      {text}
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-zinc-700">
              Thời gian (phút)
              <input
                type="number"
                required
                min={5}
                max={180}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className={fieldClass}
              />
            </label>
          </div>
          <label className="block text-xs font-semibold text-zinc-700">
            Nội dung kiểm tra — mỗi bài/chủ đề một dòng
            <textarea
              rows={3}
              value={scope}
              required
              onChange={(e) => setScope(e.target.value)}
              placeholder={"Phép nhân đa thức\nHằng đẳng thức đáng nhớ"}
              className={fieldClass}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-orange-700">
              {error}
            </p>
          )}
          <button type="submit" className="desk-button desk-button-primary">
            Dựng bản nháp của tôi
          </button>
        </form>
      </details>
    </div>
  );
}
