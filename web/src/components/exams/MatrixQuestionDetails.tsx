import { Plus, Trash2 } from "lucide-react";
import {
  COGNITIVE_LEVELS,
  QUESTION_TYPE_LABELS,
  createQuestionPlan,
  formatScoreVi,
  getActiveQuestionTypes,
  getCognitiveLabels,
  getQuestionPlans,
  setQuestionPlans,
  type DetailedQuestionType,
  type ExamMatrixConfig,
  type MatrixQuestionPlan,
} from "@/lib/exams/matrix";
import { matrixFields } from "@/lib/exams/matrixFields";
import type { MatrixValidationIssue } from "@/lib/exams/matrixValidation";
import { MatrixFieldError, matrixFieldClassName, matrixFieldProps } from "./MatrixFieldFeedback";

interface MatrixQuestionDetailsProps {
  config: ExamMatrixConfig;
  onChange: (config: ExamMatrixConfig) => void;
  issues?: readonly MatrixValidationIssue[];
}

export function MatrixQuestionDetails({ config, onChange, issues = [] }: MatrixQuestionDetailsProps) {
  const labels = getCognitiveLabels(config.standard);
  const types = getActiveQuestionTypes(config).filter((type): type is DetailedQuestionType => type === "essay" || type === "true_false_4");
  if (!types.length) return null;
  function update(rowId: string, type: DetailedQuestionType, plans: MatrixQuestionPlan[]) {
    onChange({ ...config, topics: config.topics.map((row) => row.id === rowId ? setQuestionPlans(row, type, plans) : row) });
  }
  const fieldClass = `rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 ${matrixFieldClassName}`;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Chi tiết câu Đúng/Sai và Tự luận</h2>
        <p className="mt-1 text-xs text-slate-600">Thêm/xóa câu ở đây. Đặt mức độ từng ý và điểm riêng từng câu/ý; bảng ma trận tự cập nhật. Mỗi ý gắn với yêu cầu cần đạt cùng mức của nội dung tương ứng trong Bản đặc tả.</p>
      </div>
      {config.topics.map((row, rowIndex) => (
        <details key={row.id} className="rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">{rowIndex + 1}. {row.topic || "Chưa đặt tên chủ đề"}</summary>
          {types.map((type) => {
            const plans = getQuestionPlans(row, type, config);
            function change(index: number, patch: Partial<MatrixQuestionPlan>) {
              update(row.id, type, plans.map((plan, i) => i === index ? { ...plan, ...patch } : plan));
            }
            return (
              <div key={type} className="mt-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-800">{QUESTION_TYPE_LABELS[type].short} — {plans.length} câu</h3>
                  <button type="button" onClick={() => update(row.id, type, [...plans, createQuestionPlan(`${row.id}-${type}-${Date.now()}-${plans.length}`, type, "nhan_biet", config.pointsPerQuestion[type])])} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700"><Plus className="h-3.5 w-3.5" />Thêm câu</button>
                </div>
                {plans.map((plan, index) => (
                  <div key={plan.id} {...matrixFieldProps(issues, matrixFields.question(rowIndex, type, index))} tabIndex={-1} className={`space-y-2 rounded-xl border border-transparent bg-slate-50 p-3 focus:outline-2 focus:outline-indigo-500 ${matrixFieldClassName}`}>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-semibold text-slate-800">Câu {index + 1}</span>
                      <label className="text-xs text-slate-600">Điểm câu <input {...matrixFieldProps(issues, matrixFields.questionPoints(rowIndex, type, index))} aria-label={`${row.topic} ${QUESTION_TYPE_LABELS[type].short} câu ${index + 1} điểm`} type="number" min={0} max={10} step="0.01" value={plan.points} onChange={(e) => change(index, { points: Number(e.target.value) })} className={`${fieldClass} w-20`} /></label>
                      {plan.parts.length === 0 && <select aria-label={`Mức độ câu ${index + 1}`} value={plan.level} onChange={(e) => change(index, { level: e.target.value as MatrixQuestionPlan["level"] })} className={fieldClass}>{COGNITIVE_LEVELS.map((level) => <option key={level} value={level}>{labels[level].short}</option>)}</select>}
                      <button type="button" aria-label={`Xóa ${QUESTION_TYPE_LABELS[type].short} câu ${index + 1}`} onClick={() => update(row.id, type, plans.filter((_, i) => i !== index))} className="ml-auto p-1 text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                    <MatrixFieldError issues={issues} fieldId={matrixFields.question(rowIndex, type, index)} />
                    <MatrixFieldError issues={issues} fieldId={matrixFields.questionPoints(rowIndex, type, index)} />
                    {plan.parts.map((part, partIndex) => (
                      <div key={part.id} className="flex flex-wrap items-center gap-2 text-xs">
                        {type === "essay" ? <input {...matrixFieldProps(issues, matrixFields.partLabel(rowIndex, type, index, partIndex))} aria-label={`Nhãn ý câu ${index + 1}`} value={part.label} onChange={(e) => change(index, { parts: plan.parts.map((p, i) => i === partIndex ? { ...p, label: e.target.value } : p) })} className={`${fieldClass} w-16`} /> : <span className="w-8 text-slate-700">Ý {part.label}</span>}
                        <select aria-label={`Mức độ câu ${index + 1} ý ${part.label}`} value={part.level} onChange={(e) => change(index, { parts: plan.parts.map((p, i) => i === partIndex ? { ...p, level: e.target.value as typeof p.level } : p) })} className={fieldClass}>{COGNITIVE_LEVELS.map((level) => <option key={level} value={level}>{labels[level].short}</option>)}</select>
                        {(type === "essay" || config.trueFalseScoring === "per_statement") && <label className="text-slate-600">Điểm ý <input {...matrixFieldProps(issues, matrixFields.partPoints(rowIndex, type, index, partIndex))} aria-label={`Điểm câu ${index + 1} ý ${part.label}`} type="number" min={0} max={10} step="0.01" value={part.points} onChange={(e) => change(index, { parts: plan.parts.map((p, i) => i === partIndex ? { ...p, points: Number(e.target.value) } : p) })} className={`${fieldClass} w-20`} /></label>}
                        {type === "essay" && <button type="button" onClick={() => change(index, { parts: plan.parts.filter((_, i) => i !== partIndex) })} aria-label={`Xóa ý ${part.label}`} className="text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                        <div className="w-full">
                          <MatrixFieldError issues={issues} fieldId={matrixFields.partLabel(rowIndex, type, index, partIndex)} />
                          <MatrixFieldError issues={issues} fieldId={matrixFields.partPoints(rowIndex, type, index, partIndex)} />
                        </div>
                      </div>
                    ))}
                    {type === "essay" && <button type="button" onClick={() => change(index, { parts: [...plan.parts, { id: `${plan.id}-part-${Date.now()}`, label: String(plan.parts.length + 1), level: plan.level, points: 0 }] })} className="text-xs font-semibold text-indigo-700">+ Thêm ý / biểu điểm</button>}
                    {plan.parts.length > 0 && (type === "essay" || config.trueFalseScoring === "per_statement") && <div {...matrixFieldProps(issues, matrixFields.partsTotal(rowIndex, type, index))} tabIndex={-1} className={`rounded-lg border border-transparent p-2 text-xs text-slate-500 focus:outline-2 focus:outline-indigo-500 ${matrixFieldClassName}`}>Tổng các ý: {formatScoreVi(plan.parts.reduce((sum, part) => sum + part.points, 0))} / {formatScoreVi(plan.points)} điểm. Tổng phải khớp điểm câu.<MatrixFieldError issues={issues} fieldId={matrixFields.partsTotal(rowIndex, type, index)} /></div>}
                  </div>
                ))}
              </div>
            );
          })}
        </details>
      ))}
    </section>
  );
}