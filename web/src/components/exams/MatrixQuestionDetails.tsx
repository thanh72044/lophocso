import { Plus, Trash2 } from "lucide-react";
import {
  QUESTION_TYPE_LABELS,
  createQuestionPlan,
  formatScoreVi,
  getActiveQuestionTypes,
  getQuestionPartLabel,
  getQuestionPlans,
  setQuestionPlans,
  type DetailedQuestionType,
  type ExamMatrixConfig,
  type MatrixQuestionPlan,
} from "@/lib/exams/matrix";
import { matrixFields } from "@/lib/exams/matrixFields";
import type { MatrixValidationIssue } from "@/lib/exams/matrixValidation";
import { MatrixFieldError, matrixFieldClassName, matrixFieldProps } from "./MatrixFieldFeedback";
import { CognitiveLevelSelect } from "./CognitiveLevelSelect";

interface MatrixQuestionDetailsProps {
  config: ExamMatrixConfig;
  onChange: (config: ExamMatrixConfig) => void;
  issues?: readonly MatrixValidationIssue[];
}

export function MatrixQuestionDetails({ config, onChange, issues = [] }: MatrixQuestionDetailsProps) {
  const types = getActiveQuestionTypes(config).filter((type): type is DetailedQuestionType => type === "essay" || type === "true_false_4");
  if (!types.length) return null;
  function update(rowId: string, type: DetailedQuestionType, plans: MatrixQuestionPlan[]) {
    onChange({ ...config, topics: config.topics.map((row) => row.id === rowId ? setQuestionPlans(row, type, plans) : row) });
  }
  const fieldClass = `rounded-md border border-paper-300 bg-white px-2 py-1.5 text-xs text-slate-900 ${matrixFieldClassName}`;
  return (
    <section className="space-y-4 rounded-md border border-paper-300 bg-paper-50 p-5">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Chi tiết câu Đúng/Sai và Tự luận</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">Thêm câu và phân bổ điểm tại đây. Với Đúng/Sai, mỗi câu gồm 4 nhận định a, b, c, d; học sinh đánh giá từng nhận định là đúng hoặc sai. Với tự luận, có thể chia câu thành các phần trả lời có điểm riêng.</p>
        <details className="mt-3 text-xs leading-relaxed text-slate-500">
          <summary className="cursor-pointer font-medium">Chọn mức độ nhận thức để làm gì?</summary>
          <p className="mt-1">Mức độ nhận thức cho biết học sinh cần làm gì: nhận biết kiến thức, giải thích kiến thức hay vận dụng để giải quyết nhiệm vụ. Chọn theo yêu cầu cần đạt trong Bản đặc tả; các nhận định trong cùng một câu có thể có mức khác nhau.</p>
          <p className="mt-1">Đây không phải ô chọn đáp án Đúng/Sai và không chỉ là xếp câu dễ, trung bình hay khó. Phần này mới lập kế hoạch ma trận, chưa nhập nội dung câu hỏi hoặc đáp án.</p>
        </details>
      </div>
      {config.topics.map((row, rowIndex) => (
        <details key={row.id} className="rounded-md border border-paper-300 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">{rowIndex + 1}. {row.topic || "Chưa đặt tên chủ đề"}</summary>
          {types.map((type) => {
            const plans = getQuestionPlans(row, type, config);
            const partName = getQuestionPartLabel(type);
            const partNameLower = partName.toLocaleLowerCase("vi-VN");
            function change(index: number, patch: Partial<MatrixQuestionPlan>) {
              update(row.id, type, plans.map((plan, i) => i === index ? { ...plan, ...patch } : plan));
            }
            return (
              <div key={type} className="mt-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-800">{QUESTION_TYPE_LABELS[type].short} — {plans.length} câu</h3>
                  <button type="button" onClick={() => update(row.id, type, [...plans, createQuestionPlan(`${row.id}-${type}-${Date.now()}-${plans.length}`, type, "nhan_biet", config.pointsPerQuestion[type])])} className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-chalk-700 hover:underline"><Plus className="h-3.5 w-3.5" />Thêm câu</button>
                </div>
                {plans.map((plan, index) => (
                  <div key={plan.id} {...matrixFieldProps(issues, matrixFields.question(rowIndex, type, index))} tabIndex={-1} className={`space-y-2 rounded-md border border-transparent bg-paper-100 p-3 focus:outline-2 focus:outline-chalk-600 ${matrixFieldClassName}`}>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-semibold text-slate-800">Câu {index + 1}</span>
                      <label className="text-xs text-slate-600">Điểm câu <input {...matrixFieldProps(issues, matrixFields.questionPoints(rowIndex, type, index))} aria-label={`${row.topic} ${QUESTION_TYPE_LABELS[type].short} câu ${index + 1} điểm`} type="number" min={0} max={10} step="0.01" value={plan.points} onChange={(e) => change(index, { points: Number(e.target.value) })} className={`${fieldClass} w-20`} /></label>
                      <button type="button" aria-label={`Xóa ${QUESTION_TYPE_LABELS[type].short} câu ${index + 1}`} onClick={() => update(row.id, type, plans.filter((_, i) => i !== index))} className="ml-auto p-1 text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                    <MatrixFieldError issues={issues} fieldId={matrixFields.question(rowIndex, type, index)} />
                    <MatrixFieldError issues={issues} fieldId={matrixFields.questionPoints(rowIndex, type, index)} />
                    {plan.parts.length === 0 && <CognitiveLevelSelect id={matrixFields.questionLevel(rowIndex, type, index)} standard={config.standard} context={`câu ${index + 1} — ${row.topic}`} value={plan.level} onChange={(level) => change(index, { level })} />}
                    {plan.parts.map((part, partIndex) => (
                      <div key={part.id} className="flex flex-wrap items-start gap-3 rounded-md border border-paper-300 bg-white p-3 text-xs">
                        {type === "essay" ? <label className="text-slate-700">Ký hiệu phần trả lời<input {...matrixFieldProps(issues, matrixFields.partLabel(rowIndex, type, index, partIndex))} aria-label={`Ký hiệu phần trả lời câu ${index + 1}`} value={part.label} onChange={(e) => change(index, { parts: plan.parts.map((p, i) => i === partIndex ? { ...p, label: e.target.value } : p) })} className={`${fieldClass} mt-1 block w-20`} /></label> : <span className="w-full font-semibold text-slate-800 sm:w-28 sm:pt-6">Nhận định {part.label}</span>}
                        <CognitiveLevelSelect id={matrixFields.partLevel(rowIndex, type, index, partIndex)} standard={config.standard} context={`câu ${index + 1}, ${partNameLower} ${part.label} — ${row.topic}`} value={part.level} onChange={(level) => change(index, { parts: plan.parts.map((p, i) => i === partIndex ? { ...p, level } : p) })} />
                        {(type === "essay" || config.trueFalseScoring === "per_statement") && <label className="text-slate-600">{type === "essay" ? "Điểm phần trả lời" : "Điểm nhận định"}<input {...matrixFieldProps(issues, matrixFields.partPoints(rowIndex, type, index, partIndex))} aria-label={`Điểm câu ${index + 1}, ${partNameLower} ${part.label}`} type="number" min={0} max={10} step="0.01" value={part.points} onChange={(e) => change(index, { parts: plan.parts.map((p, i) => i === partIndex ? { ...p, points: Number(e.target.value) } : p) })} className={`${fieldClass} mt-1 block w-20`} /></label>}
                        {type === "essay" && <button type="button" onClick={() => change(index, { parts: plan.parts.filter((_, i) => i !== partIndex) })} aria-label={`Xóa phần trả lời ${part.label}`} className="ml-auto pt-1 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                        <div className="w-full">
                          <MatrixFieldError issues={issues} fieldId={matrixFields.partLabel(rowIndex, type, index, partIndex)} />
                          <MatrixFieldError issues={issues} fieldId={matrixFields.partPoints(rowIndex, type, index, partIndex)} />
                        </div>
                      </div>
                    ))}
                    {type === "essay" && <button type="button" onClick={() => change(index, { parts: [...plan.parts, { id: `${plan.id}-part-${Date.now()}`, label: String(plan.parts.length + 1), level: plan.level, points: 0 }] })} className="min-h-9 text-xs font-semibold text-chalk-700 hover:underline">+ Thêm phần trả lời / biểu điểm</button>}
                    {plan.parts.length > 0 && (type === "essay" || config.trueFalseScoring === "per_statement") && <div {...matrixFieldProps(issues, matrixFields.partsTotal(rowIndex, type, index))} tabIndex={-1} className={`rounded-md border border-transparent p-2 text-xs text-slate-500 focus:outline-2 focus:outline-chalk-600 ${matrixFieldClassName}`}>Tổng điểm các {partNameLower}: {formatScoreVi(plan.parts.reduce((sum, part) => sum + part.points, 0))} / {formatScoreVi(plan.points)} điểm. Tổng phải khớp điểm câu.<MatrixFieldError issues={issues} fieldId={matrixFields.partsTotal(rowIndex, type, index)} /></div>}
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