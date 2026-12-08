import { COGNITIVE_LEVELS, ASSESSMENT_PERIOD_LABELS, TRUE_FALSE_SCORING_LABELS, getActiveQuestionTypes, getCognitiveLabels, getTopicTypeLevelStats, type AssessmentPeriod, type TrueFalseScoring } from "@/lib/exams/matrix";
import { ASSESSMENT_SOURCES, getAssessmentNotes } from "@/lib/exams/assessmentRules";
import type { MatrixDraft } from "@/lib/exams/matrixTemplates";
import type { MatrixValidationIssue } from "@/lib/exams/matrixValidation";
import { STANDARD_SUBJECTS } from "@/lib/constants/subjects";
import { matrixFields } from "@/lib/exams/matrixFields";
import { MatrixFieldError, matrixFieldProps } from "./MatrixFieldFeedback";
import { MatrixPreview } from "./MatrixPreview";

export function MatrixQuickEditor({ draft, issues, onChange, onAdvanced }: {
  draft: MatrixDraft;
  issues: readonly MatrixValidationIssue[];
  onChange: (draft: MatrixDraft) => void;
  onAdvanced: () => void;
}) {
  const { matrix } = draft;
  const labels = getCognitiveLabels(matrix.standard);
  const types = getActiveQuestionTypes(matrix);
  const inputClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-indigo-500";
  function change(next: MatrixDraft) {
    onChange({ ...next, matrix: { ...next.matrix, reviewStatus: "draft", ...(next.matrix.starterTemplate ? { starterTemplate: { ...next.matrix.starterTemplate, contentReviewed: false } } : {}) } });
  }
  function changeRow(index: number, patch: Partial<(typeof matrix.topics)[number]>) {
    change({ ...draft, matrix: { ...matrix, topics: matrix.topics.map((row, i) => i === index ? { ...row, ...patch } : row) } });
  }
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4"><h2 className="font-bold text-slate-900">1. Thông tin của thầy cô</h2><p className="mt-1 text-xs text-slate-500">Trường và người ra đề lấy từ hồ sơ khi xuất Word. Chỉ sửa phần cần thay đổi.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-600 sm:col-span-2">Tên bài kiểm tra<input {...matrixFieldProps(issues, matrixFields.title)} value={draft.title} onChange={(e) => change({ ...draft, title: e.target.value })} className={inputClass} /><MatrixFieldError issues={issues} fieldId={matrixFields.title} /></label>
            <label className="text-xs font-medium text-slate-600">Môn học<select {...matrixFieldProps(issues, matrixFields.subject)} value={draft.subject} onChange={(e) => change({ ...draft, subject: e.target.value })} className={inputClass}><option value="">Chọn môn học</option>{draft.subject && !STANDARD_SUBJECTS.includes(draft.subject) && <option>{draft.subject}</option>}{STANDARD_SUBJECTS.map((subject) => <option key={subject}>{subject}</option>)}</select><MatrixFieldError issues={issues} fieldId={matrixFields.subject} /></label>
            <label className="text-xs font-medium text-slate-600">Khối lớp<select {...matrixFieldProps(issues, matrixFields.grade)} value={draft.grade} onChange={(e) => change({ ...draft, grade: e.target.value })} className={inputClass}><option value="">Chọn khối lớp</option>{draft.grade && !Array.from({ length: matrix.standard === "tt27" ? 5 : 7 }, (_, i) => `Lớp ${i + (matrix.standard === "tt27" ? 1 : 6)}`).includes(draft.grade) && <option>{draft.grade}</option>}{Array.from({ length: matrix.standard === "tt27" ? 5 : 7 }, (_, i) => `Lớp ${i + (matrix.standard === "tt27" ? 1 : 6)}`).map((grade) => <option key={grade}>{grade}</option>)}</select><MatrixFieldError issues={issues} fieldId={matrixFields.grade} /></label>
            <label className="text-xs font-medium text-slate-600">Thời điểm<select {...matrixFieldProps(issues, matrixFields.period)} value={matrix.assessmentPeriod} onChange={(e) => change({ ...draft, matrix: { ...matrix, assessmentPeriod: e.target.value as AssessmentPeriod } })} className={inputClass}>{Object.entries(ASSESSMENT_PERIOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><MatrixFieldError issues={issues} fieldId={matrixFields.period} /></label>
            <label className="text-xs font-medium text-slate-600">Thời gian (phút)<input {...matrixFieldProps(issues, matrixFields.duration)} type="number" min={5} max={180} value={draft.durationMinutes} onChange={(e) => change({ ...draft, durationMinutes: Number(e.target.value) })} className={inputClass} /><MatrixFieldError issues={issues} fieldId={matrixFields.duration} /></label>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">Đổi môn, khối hoặc phạm vi không tự chuyển nội dung chuyên môn. Thầy cô cần sửa yêu cầu cần đạt cho phù hợp; đổi cấp học bằng cách chọn lại mẫu hoặc vào chỉnh nâng cao.</p>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div><h2 className="font-bold text-slate-900">2. Chỉnh nội dung đã có sẵn</h2><p className="mt-1 text-xs leading-5 text-slate-500">Không phải điền lại từ đầu. Mở từng nội dung để sửa; phân bổ câu/điểm đã có trong mẫu.</p></div>
          {matrix.topics.map((row, index) => <details key={row.id} className="rounded-xl border border-slate-200 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800">{index + 1}. {row.topic || "Chưa đặt tên"}</summary>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-medium text-slate-600">Chủ đề / Chương<input {...matrixFieldProps(issues, matrixFields.topicName(index))} value={row.topic} onChange={(e) => changeRow(index, { topic: e.target.value })} className={inputClass} /><MatrixFieldError issues={issues} fieldId={matrixFields.topicName(index)} /></label>
              <label className="block text-xs font-medium text-slate-600">Nội dung / Đơn vị kiến thức<textarea {...matrixFieldProps(issues, matrixFields.content(index))} rows={2} value={row.content} onChange={(e) => changeRow(index, { content: e.target.value })} className={inputClass} /><MatrixFieldError issues={issues} fieldId={matrixFields.content(index)} /></label>
              {COGNITIVE_LEVELS.filter((level) => types.some((type) => getTopicTypeLevelStats(row, type, matrix).levels[level].count > 0)).map((level) => <label key={level} className="block text-xs font-medium text-slate-600">Yêu cầu cần đạt — {labels[level].full}<textarea {...matrixFieldProps(issues, matrixFields.requirement(index, level))} rows={3} value={row.requirements[level]} placeholder="Mô tả kiến thức, kỹ năng học sinh cần thể hiện với nội dung này." onChange={(e) => changeRow(index, { requirements: { ...row.requirements, [level]: e.target.value } })} className={inputClass} /><MatrixFieldError issues={issues} fieldId={matrixFields.requirement(index, level)} /></label>)}
              <label className="block text-xs font-medium text-slate-600">Năng lực / Mã năng lực theo chương trình môn (khi áp dụng)<input value={row.competencyCodes ?? ""} onChange={(e) => changeRow(index, { competencyCodes: e.target.value })} className={inputClass} placeholder="Ghi đúng tên/mã năng lực của môn, không tự suy đoán." /></label>
            </div>
          </details>)}
          <button type="button" onClick={onAdvanced} className="text-sm font-semibold text-indigo-700 hover:underline">Chỉnh nâng cao: số câu, điểm, mức độ, thêm/xóa nội dung →</button>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">3. Rà soát trước khi xuất</h2>
          {matrix.starterTemplate && <div {...matrixFieldProps(issues, matrixFields.templateReview)} tabIndex={-1} className="mt-3 rounded-xl bg-indigo-50 p-3 text-xs leading-5 text-indigo-900"><p className="font-semibold">Nguồn: {matrix.starterTemplate.name}</p><p className="mt-1">Nội dung mẫu chỉ minh họa, chưa được thẩm định cho môn/khối/thời điểm thực tế. Bản nháp vẫn lưu/xuất được.</p><label className="mt-3 flex items-start gap-2"><input type="checkbox" className="mt-1" checked={matrix.starterTemplate.contentReviewed} onChange={(e) => onChange({ ...draft, matrix: { ...matrix, reviewStatus: "draft", starterTemplate: { ...matrix.starterTemplate!, contentReviewed: e.target.checked } } })} /><span>Tôi đã đối chiếu nội dung, yêu cầu cần đạt, phân bổ và hướng dẫn đang áp dụng tại đơn vị.</span></label><MatrixFieldError issues={issues} fieldId={matrixFields.templateReview} /></div>}
          {types.includes("true_false_4") && <label className="mt-4 block text-xs font-medium text-slate-600">Cách chấm Đúng/Sai — chọn theo hướng dẫn áp dụng<select {...matrixFieldProps(issues, matrixFields.trueFalseScoring)} value={matrix.trueFalseScoring} onChange={(e) => change({ ...draft, matrix: { ...matrix, trueFalseScoring: e.target.value as TrueFalseScoring } })} className={inputClass}>{Object.entries(TRUE_FALSE_SCORING_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><MatrixFieldError issues={issues} fieldId={matrixFields.trueFalseScoring} /><span className="mt-2 block text-xs font-normal leading-5 text-slate-500">Không tự áp dụng lũy tiến. Muốn chỉnh mức độ hoặc điểm từng nhận định, mở Chỉnh nâng cao.</span></label>}
          <details className="mt-4 text-xs text-slate-600"><summary className="cursor-pointer font-semibold">Căn cứ áp dụng & các lưu ý theo cấp học</summary><label className="mt-3 block">Căn cứ chung đã điền sẵn — bổ sung hướng dẫn địa phương/đơn vị nếu có<textarea {...matrixFieldProps(issues, matrixFields.guidance)} rows={4} value={matrix.guidanceReference} onChange={(e) => change({ ...draft, matrix: { ...matrix, guidanceReference: e.target.value } })} className={inputClass} /><MatrixFieldError issues={issues} fieldId={matrixFields.guidance} /></label><ul className="mt-3 space-y-3 leading-5">{getAssessmentNotes(matrix.standard, draft.grade, matrix.assessmentPeriod).map((note) => <li key={note}>• {note}</li>)}</ul><div className="mt-4 flex flex-col gap-2">{ASSESSMENT_SOURCES.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline">{source.label} ↗</a>)}</div></details>
        </section>
      </div>
      <MatrixPreview draft={draft} />
    </div>
  );
}