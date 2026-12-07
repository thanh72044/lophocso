import {
  COGNITIVE_LEVELS,
  QUESTION_TYPE_LABELS,
  getActiveQuestionTypes,
  getCognitiveLabels,
  getQuestionItemLabel,
  getTopicTypeLevelStats,
  type ExamMatrixConfig,
} from "@/lib/exams/matrix";
import { matrixFields } from "@/lib/exams/matrixFields";
import type { MatrixValidationIssue } from "@/lib/exams/matrixValidation";
import { MatrixFieldError, matrixFieldClassName, matrixFieldProps } from "./MatrixFieldFeedback";

export function MatrixSpecification({ config, onChange, issues = [] }: {
  config: ExamMatrixConfig;
  onChange: (config: ExamMatrixConfig) => void;
  issues?: readonly MatrixValidationIssue[];
}) {
  const types = getActiveQuestionTypes(config);
  const labels = getCognitiveLabels(config.standard);
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Bản đặc tả theo nội dung và mức độ</h2>
        <p className="mt-1 text-xs text-slate-600">Mỗi dòng ma trận là một đơn vị nội dung thuộc chủ đề. Có thể lặp tên chủ đề cho nhiều đơn vị. Nhập yêu cầu cần đạt thực tế cho mọi mức có câu, nhận định Đúng/Sai hoặc phần trả lời tự luận; không tự điền bằng mô tả chung.</p>
      </div>
      {config.topics.map((row, index) => (
        <div key={row.id} className="space-y-3 rounded-xl border border-slate-200 p-4">
          <h3 className="text-sm font-semibold text-slate-900">{index + 1}. {row.topic || "Chưa đặt tên chủ đề"}</h3>
          <label className="block text-xs font-medium text-slate-700">
            Đơn vị kiến thức / Nội dung đánh giá
            <input {...matrixFieldProps(issues, matrixFields.content(index))} value={row.content} onChange={(e) => onChange({ ...config, topics: config.topics.map((item) => item.id === row.id ? { ...item, content: e.target.value } : item) })} placeholder="VD: Phép nhân đa thức; đọc hiểu văn bản..." className={`mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 ${matrixFieldClassName}`} />
            <MatrixFieldError issues={issues} fieldId={matrixFields.content(index)} />
          </label>
          {row.requirement && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Mô tả cũ/gợi ý (giữ nguyên để tham khảo, chưa thay yêu cầu theo từng mức): {row.requirement}</p>}
          <div className="grid gap-3 md:grid-cols-3">
            {COGNITIVE_LEVELS.map((level) => {
              const details = types.flatMap((type) => {
                const stats = getTopicTypeLevelStats(row, type, config).levels[level];
                return stats.count > 0 ? [`${QUESTION_TYPE_LABELS[type].short}: ${stats.count} ${getQuestionItemLabel(type)}`] : [];
              });
              return (
                <div key={level} className="rounded-xl bg-slate-50 p-3">
                  <label className="block text-xs font-semibold text-slate-800">
                    {labels[level].full}{details.length > 0 ? " *" : " (chưa phân bổ câu hỏi)"}
                    <textarea {...matrixFieldProps(issues, matrixFields.requirement(index, level))} rows={4} value={row.requirements[level]} onChange={(e) => onChange({ ...config, topics: config.topics.map((item) => item.id === row.id ? { ...item, requirements: { ...item.requirements, [level]: e.target.value } } : item) })} placeholder="Yêu cầu cần đạt theo chương trình và nội dung kiểm tra..." className={`mt-2 w-full rounded-lg border border-slate-300 bg-white p-2 text-xs font-normal text-slate-900 ${matrixFieldClassName}`} />
                    <MatrixFieldError issues={issues} fieldId={matrixFields.requirement(index, level)} />
                  </label>
                  <p className="mt-1 text-xs text-slate-600">{details.join("; ") || "Chưa phân bổ"}</p>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}