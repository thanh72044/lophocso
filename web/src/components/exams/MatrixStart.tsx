"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, Copy, FileText, SlidersHorizontal } from "lucide-react";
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
  const fieldClass = "desk-field";

  function buildStructure(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (!subjects.includes(subject)) { setError("Chọn lại môn phù hợp với khối lớp."); return; }
    try { onStart(createStructureDraft({ grade, subject, period, durationMinutes: duration, scope })); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tạo được bản nháp."); }
  }

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-8">
      <Link href="/exams" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-chalk-700 hover:underline"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Danh sách đã lưu</Link>
      <section className="grid overflow-hidden rounded-lg border border-chalk-800 bg-chalk-900 text-paper-50 lg:grid-cols-[1fr_280px]">
        <div className="p-6 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ochre-300">Bàn soạn giáo viên / Hồ sơ kiểm tra</p>
          <h1 className="mt-5 max-w-2xl font-editorial text-3xl leading-tight sm:text-[2.65rem]">Khung có sẵn — thầy cô chỉ điền nội dung</h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-chalk-100">Không cần kẻ lại bảng. Mở khung theo cấp học, điền Ma trận &amp; Bản đặc tả ngay trên tài liệu rồi mang bản Word về chỉnh tiếp.</p>
          <ol className="mt-7 flex flex-wrap gap-x-6 gap-y-3 border-t border-chalk-600 pt-5 text-sm text-paper-50" aria-label="Các bước tạo ma trận">
            {["Mở khung", "Điền nội dung", "Tải Word"].map((text, index) => <li key={text} className="flex items-center gap-2"><span className="font-mono text-xs text-ochre-300">0{index + 1}</span>{text}</li>)}
          </ol>
        </div>
        <aside className="flex flex-col justify-between border-t border-chalk-600 bg-chalk-800 p-6 lg:border-t-0 lg:border-l lg:p-8">
          <FileText aria-hidden="true" className="mb-4 h-8 w-8 text-ochre-300" strokeWidth={1.25} />
          <div><p className="font-editorial text-xl">Tập trung vào bài dạy.</p><p className="mt-3 text-sm leading-6 text-chalk-100">Tiêu đề, hai bảng và khung ký đã có sẵn. Sửa cách trình bày riêng khi cần.</p></div>
          <p className="mt-6 border-t border-chalk-600 pt-4 text-xs font-medium text-ochre-300">Không dùng AI · Không trừ lượt</p>
        </aside>
      </section>

      <section aria-label="Mở khung trống cho mọi môn" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-editorial text-2xl text-chalk-900">Thầy cô đang soạn cho cấp nào?</h2><span className="text-xs text-slate-600">Mở ngay, không cần cấu hình trước</span></div>
        <div className="grid gap-5 md:grid-cols-2">
        {(["cv7991", "tt27"] as const).map((standard, index) => <article key={standard} className="flex min-w-0 flex-col border-t-4 border-chalk-600 bg-paper-50 p-6 sm:p-7">
          <div className="flex items-center justify-between"><span className="desk-kicker">{standard === "tt27" ? "Thông tư 27 · Mức 1–2–3" : "Công văn 7991 · Biết–Hiểu–Vận dụng"}</span><span aria-hidden="true" className="ml-3 font-editorial text-3xl text-paper-400">0{index + 1}</span></div>
          <h3 className="mt-4 font-editorial text-2xl text-chalk-900">{standard === "tt27" ? "Khung Tiểu học" : "Khung THCS / THPT"}</h3>
          <p className="mt-3 mb-5 text-sm leading-6 text-slate-600">{standard === "tt27" ? "Mức 1–2–3 theo TT27; bố cục do sản phẩm cung cấp, không ép một mẫu chung." : "Khung tham khảo phụ lục CV7991; THCS đối chiếu hướng dẫn của đơn vị."} Nội dung chuyên môn để trống, số câu/điểm có gợi ý để sửa.</p>
          <button type="button" onClick={() => onStart(createFormDraft(standard))} className="desk-button desk-button-primary mt-auto w-full justify-between">{standard === "tt27" ? "Mở khung Tiểu học" : "Mở khung THCS / THPT"}<ArrowRight aria-hidden="true" className="h-4 w-4" /></button>
        </article>)}
        </div>
      </section>

      <details className="desk-fold">
        <summary className="cursor-pointer text-sm font-bold text-slate-800">Xem ví dụ đã điền nội dung (Toán 4 / 8 / 10)</summary>
        <section aria-labelledby="template-library-title" className="mt-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="template-library-title" className="text-lg font-bold text-slate-900">Thử một mẫu có sẵn</h2>
          <div className="flex flex-wrap gap-1 border-b border-paper-300" aria-label="Lọc cấp học">
            {["Tất cả", "Tiểu học", "THCS", "THPT"].map((item) => <button type="button" key={item} aria-pressed={stage === item} onClick={() => setStage(item)} className="desk-mode">{item}</button>)}
          </div>
        </div>
        <p className="text-xs leading-5 text-slate-500">Hiện có 3 mẫu Toán để thử trải nghiệm, chưa phải thư viện đủ mọi môn/lớp hay mẫu chuyên môn đã thẩm định. Đổi môn hoặc phạm vi khác: dùng cấu trúc bên dưới hoặc bản đã lưu.</p>
        <div className="grid gap-4 md:grid-cols-3">
          {MATRIX_TEMPLATES.filter((item) => stage === "Tất cả" || stage === item.stage).map((template) => (
            <article key={template.id} className="flex flex-col border border-paper-300 bg-white p-5">
              <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-chalk-700">{template.stage} · {template.grade}</span><BookOpen aria-hidden="true" className="h-5 w-5 text-chalk-600" /></div>
              <h3 className="mt-4 text-base font-bold text-slate-900">{template.name}</h3>
              <p className="mt-2 text-xs leading-5 text-slate-500">{template.description}</p>
              <ul className="my-4 space-y-2 text-sm text-slate-700">{template.topics.map((row) => <li key={row.topic}>• {row.topic}</li>)}</ul>
              <span className="mb-4 text-xs text-slate-500">Nội dung minh họa · Cần duyệt chuyên môn</span>
              <button type="button" onClick={() => onStart(createTemplateDraft(template.id))} className="desk-button mt-auto">Dùng mẫu này<ArrowRight aria-hidden="true" className="h-4 w-4" /></button>
            </article>
          ))}
        </div>
      </section>
      </details>

      <div className="grid gap-6 border-y border-paper-300 py-6 md:grid-cols-2">
        <Link href="/exams" className="group flex items-start gap-4"><Copy aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-chalk-600" /><div><h2 className="font-semibold text-chalk-800 group-hover:underline">Dùng lại bản đã lưu</h2><p className="mt-2 text-sm leading-6 text-slate-600">Chọn “Tạo bản sao” để giữ cấu trúc và nội dung cũ, không ghi đè bản gốc.</p></div></Link>
        <button type="button" onClick={onAdvanced} className="group flex items-start gap-4 text-left"><SlidersHorizontal aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-chalk-600" /><span><span className="font-semibold text-chalk-800 group-hover:underline">Tự cấu hình chi tiết</span><span className="mt-2 block text-sm leading-6 text-slate-600">Bộ dựng đầy đủ để chỉnh dạng câu, mức độ và điểm thành phần theo yêu cầu riêng.</span></span></button>
      </div>

      <details className="desk-fold">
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
          <button type="submit" className="desk-button desk-button-primary">Dựng bản nháp của tôi</button>
        </form>
      </details>
    </div>
  );
}