"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, Copy, SlidersHorizontal } from "lucide-react";
import { MATRIX_TEMPLATES, createFormDraft, createTemplateDraft, createStructureDraft, type MatrixDraft } from "@/lib/exams/matrixTemplates";
import { ASSESSMENT_PERIOD_LABELS, type AssessmentPeriod } from "@/lib/exams/matrix";
import { getPrimaryPeriodicSubjects } from "@/lib/exams/assessmentRules";
import { STANDARD_SUBJECTS } from "@/lib/constants/subjects";

export function MatrixStart({ onStart, onAdvanced }: { onStart: (draft: MatrixDraft) => void; onAdvanced: () => void }) {
  const [stage, setStage] = useState("Tất cả");
  const [grade, setGrade] = useState("Lớp 4");
  const [subject, setSubject] = useState("Toán");
  const [period, setPeriod] = useState<AssessmentPeriod>("endterm_1");
  const [duration, setDuration] = useState(40);
  const [scope, setScope] = useState("");
  const [error, setError] = useState("");
  const primarySubjects = getPrimaryPeriodicSubjects(grade);
  const subjects = primarySubjects.length ? primarySubjects : STANDARD_SUBJECTS.filter((item) => !item.includes("Tiểu học"));
  const fieldClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500";

  function buildStructure(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (!subjects.includes(subject)) { setError("Chọn lại môn phù hợp với khối lớp."); return; }
    try { onStart(createStructureDraft({ grade, subject, period, durationMinutes: duration, scope })); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tạo được bản nháp."); }
  }

  return (
    <div className="space-y-6">
      <Link href="/exams" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-indigo-700"><ArrowLeft className="h-4 w-4" />Danh sách đã lưu</Link>
      <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-sky-50 p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Không phải kẻ bảng hay căn lại từ đầu</p>
        <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">Khung có sẵn — thầy cô chỉ điền nội dung</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Tiêu đề, Ma trận, Bản đặc tả và khung ký đã dựng sẵn. Nhập ngay trong tài liệu, chỉnh biểu mẫu riêng khi cần rồi tải Word để sửa tiếp. Không tốn lượt AI.</p>
        <ol className="mt-5 flex flex-wrap gap-3 text-xs font-semibold text-indigo-800" aria-label="Các bước tạo ma trận">
          {["1. Mở khung", "2. Điền nội dung", "3. Tải Word"].map((text) => <li key={text} className="rounded-full border border-indigo-100 bg-white px-4 py-2">{text}</li>)}
        </ol>
      </section>

      <section aria-label="Mở khung trống cho mọi môn" className="grid gap-4 md:grid-cols-2">
        {(["cv7991", "tt27"] as const).map((standard) => <article key={standard} className="flex flex-col rounded-2xl border border-indigo-200 bg-white p-5">
          <BookOpen className="h-5 w-5 text-indigo-600" />
          <h2 className="mt-3 font-bold text-slate-900">{standard === "tt27" ? "Khung Tiểu học" : "Khung THCS / THPT"}</h2>
          <p className="my-3 text-sm leading-6 text-slate-600">{standard === "tt27" ? "Mức 1–2–3 theo TT27; bố cục do sản phẩm cung cấp, không ép một mẫu chung." : "Khung tham khảo phụ lục CV7991; THCS đối chiếu hướng dẫn của đơn vị."} Nội dung chuyên môn để trống, số câu/điểm có gợi ý để sửa.</p>
          <button type="button" onClick={() => onStart(createFormDraft(standard))} className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700">{standard === "tt27" ? "Mở khung Tiểu học" : "Mở khung THCS / THPT"}<ArrowRight className="h-4 w-4" /></button>
        </article>)}
      </section>

      <details className="rounded-2xl border border-slate-200 bg-white p-5">
        <summary className="cursor-pointer text-sm font-bold text-slate-800">Xem ví dụ đã điền nội dung (Toán 4 / 8 / 10)</summary>
        <section aria-labelledby="template-library-title" className="mt-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="template-library-title" className="text-lg font-bold text-slate-900">Thử một mẫu có sẵn</h2>
          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" aria-label="Lọc cấp học">
            {["Tất cả", "Tiểu học", "THCS", "THPT"].map((item) => <button type="button" key={item} aria-pressed={stage === item} onClick={() => setStage(item)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${stage === item ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600"}`}>{item}</button>)}
          </div>
        </div>
        <p className="text-xs leading-5 text-slate-500">Hiện có 3 mẫu Toán để thử trải nghiệm, chưa phải thư viện đủ mọi môn/lớp hay mẫu chuyên môn đã thẩm định. Đổi môn hoặc phạm vi khác: dùng cấu trúc bên dưới hoặc bản đã lưu.</p>
        <div className="grid gap-4 md:grid-cols-3">
          {MATRIX_TEMPLATES.filter((item) => stage === "Tất cả" || stage === item.stage).map((template) => (
            <article key={template.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2"><span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">{template.stage} · {template.grade}</span><BookOpen className="h-5 w-5 text-indigo-400" /></div>
              <h3 className="mt-4 text-base font-bold text-slate-900">{template.name}</h3>
              <p className="mt-2 text-xs leading-5 text-slate-500">{template.description}</p>
              <ul className="my-4 space-y-2 text-sm text-slate-700">{template.topics.map((row) => <li key={row.topic}>• {row.topic}</li>)}</ul>
              <span className="mb-4 text-xs text-slate-500">Nội dung minh họa · Cần duyệt chuyên môn</span>
              <button type="button" onClick={() => onStart(createTemplateDraft(template.id))} className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">Dùng mẫu này<ArrowRight className="h-4 w-4" /></button>
            </article>
          ))}
        </div>
      </section>
      </details>

      <div className="grid gap-4 md:grid-cols-2">
        <Link href="/exams" className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-indigo-300"><Copy className="h-5 w-5 text-indigo-600" /><h2 className="mt-3 font-bold text-slate-900">Dùng lại bản đã lưu</h2><p className="mt-2 text-sm text-slate-500">Mở danh sách, chọn “Tạo bản sao” để giữ cấu trúc và nội dung cũ, không ghi đè bản gốc.</p></Link>
        <button type="button" onClick={onAdvanced} className="rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-indigo-300"><SlidersHorizontal className="h-5 w-5 text-slate-600" /><h2 className="mt-3 font-bold text-slate-900">Tự cấu hình chi tiết</h2><p className="mt-2 text-sm text-slate-500">Mở bộ dựng đầy đủ để chỉnh từng dạng câu, mức độ, điểm câu và điểm thành phần theo yêu cầu riêng.</p></button>
      </div>

      <details className="rounded-2xl border border-slate-200 bg-white p-5">
        <summary className="cursor-pointer text-sm font-bold text-slate-800">Chưa có mẫu phù hợp? Tạo cấu trúc theo phạm vi của tôi</summary>
        <p className="mt-3 text-xs leading-5 text-slate-500">Tự chia số câu/điểm của cấu trúc tham khảo, không sinh câu hỏi hoặc tự viết yêu cầu cần đạt. Giáo viên bổ sung yêu cầu thực tế ở bước chỉnh nội dung.</p>
        <form onSubmit={buildStructure} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-medium text-slate-600">Khối lớp<select value={grade} onChange={(e) => { setGrade(e.target.value); setSubject("Toán"); }} className={fieldClass}>{Array.from({ length: 12 }, (_, i) => `Lớp ${i + 1}`).map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="text-xs font-medium text-slate-600">Môn học<select value={subject} onChange={(e) => setSubject(e.target.value)} className={fieldClass}>{subjects.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="text-xs font-medium text-slate-600">Thời điểm<select value={period} onChange={(e) => setPeriod(e.target.value as AssessmentPeriod)} className={fieldClass}>{Object.entries(ASSESSMENT_PERIOD_LABELS).filter(([value]) => value).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
            <label className="text-xs font-medium text-slate-600">Thời gian (phút)<input type="number" required min={5} max={180} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={fieldClass} /></label>
          </div>
          <label className="block text-xs font-medium text-slate-600">Nội dung kiểm tra — mỗi bài/chủ đề một dòng<textarea rows={3} value={scope} required onChange={(e) => setScope(e.target.value)} placeholder={"Phép nhân đa thức\nHằng đẳng thức đáng nhớ"} className={fieldClass} /></label>
          {error && <p role="alert" className="text-sm text-amber-800">{error}</p>}
          <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Dựng bản nháp của tôi</button>
        </form>
      </details>
    </div>
  );
}