import {
  ASSESSMENT_PERIOD_LABELS,
  COGNITIVE_LEVELS,
  TRUE_FALSE_SCORING_LABELS,
  getCognitiveLabels,
  type AssessmentPeriod,
  type ExamMatrixConfig,
  type TrueFalseScoring,
} from "@/lib/exams/matrix";
import { matrixFields } from "@/lib/exams/matrixFields";
import type { MatrixValidationIssue } from "@/lib/exams/matrixValidation";
import { MatrixFieldError, matrixFieldClassName, matrixFieldProps } from "./MatrixFieldFeedback";

interface MatrixSettingsProps {
  config: ExamMatrixConfig;
  onChange: (config: ExamMatrixConfig) => void;
  issues?: readonly MatrixValidationIssue[];
}

export function MatrixSettings({ config, onChange, issues = [] }: MatrixSettingsProps) {
  const labels = getCognitiveLabels(config.standard);
  const inputClass = `mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 ${matrixFieldClassName}`;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Căn cứ và cấu hình kiểm tra</h2>
        <p className="mt-1 text-xs text-slate-600">
          Mẫu do LớpHọcSố cung cấp chỉ để tham khảo, không phải cấu trúc bắt buộc cho mọi môn/lớp.
          Đối chiếu chương trình và hướng dẫn đang áp dụng của Bộ, Sở hoặc trường.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-xs font-medium text-slate-700">
          Thời điểm kiểm tra
          <select {...matrixFieldProps(issues, matrixFields.period)} value={config.assessmentPeriod} onChange={(e) => onChange({ ...config, assessmentPeriod: e.target.value as AssessmentPeriod })} className={inputClass}>
            {Object.entries(ASSESSMENT_PERIOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <MatrixFieldError issues={issues} fieldId={matrixFields.period} />
        </label>
        <label className="text-xs font-medium text-slate-700">
          Căn cứ / Hướng dẫn áp dụng
          <input {...matrixFieldProps(issues, matrixFields.guidance)} value={config.guidanceReference} onChange={(e) => onChange({ ...config, guidanceReference: e.target.value })} placeholder="Số văn bản, ngày, môn/khối, hướng dẫn của đơn vị..." className={inputClass} />
          <MatrixFieldError issues={issues} fieldId={matrixFields.guidance} />
        </label>
      </div>
      {config.enabledTypes?.includes("true_false_4") && (
        <div>
          <label className="text-xs font-medium text-slate-700">
            Cách chấm Đúng/Sai (giáo viên xác nhận theo hướng dẫn áp dụng)
            <select {...matrixFieldProps(issues, matrixFields.trueFalseScoring)} value={config.trueFalseScoring} onChange={(e) => onChange({ ...config, trueFalseScoring: e.target.value as TrueFalseScoring })} className={inputClass}>
              {Object.entries(TRUE_FALSE_SCORING_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <MatrixFieldError issues={issues} fieldId={matrixFields.trueFalseScoring} />
          </label>
          {config.trueFalseScoring !== "per_statement" && <p className="mt-1 text-xs text-amber-800">Nếu dùng lũy tiến, điểm tối đa của câu chia đều cho 4 nhận định chỉ để thống kê ma trận, không phải biểu điểm độc lập cho từng nhận định. Không dùng lũy tiến mặc định cho mọi bài.</p>}
        </div>
      )}
      <div {...matrixFieldProps(issues, matrixFields.targets)} tabIndex={-1} className={`rounded-xl border border-transparent bg-slate-50 p-3 focus:outline-2 focus:outline-indigo-500 ${matrixFieldClassName}`}>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <input type="checkbox" checked={config.targetLevelPercents !== null} onChange={(e) => onChange({ ...config, targetLevelPercents: e.target.checked ? { nhan_biet: 0, thong_hieu: 0, van_dung: 0 } : null })} />
          Kiểm tra tỷ lệ điểm mục tiêu do giáo viên cấu hình
        </label>
        {config.targetLevelPercents && (
          <div className="mt-3 grid grid-cols-3 gap-3">
            {COGNITIVE_LEVELS.map((level) => <label key={level} className="text-xs text-slate-600">
              {labels[level].short} (%)
              <input {...matrixFieldProps(issues, matrixFields.targetPercent(level))} type="number" min={0} max={100} step="0.1" value={config.targetLevelPercents![level]} onChange={(e) => onChange({ ...config, targetLevelPercents: { ...config.targetLevelPercents!, [level]: Number(e.target.value) } })} className={inputClass} />
              <MatrixFieldError issues={issues} fieldId={matrixFields.targetPercent(level)} />
            </label>)}
          </div>
        )}
        <MatrixFieldError issues={issues} fieldId={matrixFields.targets} />
        <p className="mt-2 text-xs text-slate-500">Không bật nếu chưa có tỷ lệ cụ thể. Tổng mục tiêu phải bằng 100%; TT27 không được tự áp một tỷ lệ chung cho mọi môn/lớp.</p>
      </div>
      {config.standard === "tt27" && <p className="rounded-xl bg-indigo-50 p-3 text-xs text-indigo-900">Tiểu học: chọn đúng môn, lớp và thời điểm kiểm tra. Điểm bài kiểm tra theo thang 10, không dùng điểm thập phân; điểm thành phần có thể lẻ. Hệ thống chưa tự làm tròn điểm bài.</p>}
    </section>
  );
}