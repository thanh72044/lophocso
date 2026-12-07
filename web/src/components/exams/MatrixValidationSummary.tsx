import { ArrowRight, ListChecks } from "lucide-react";
import type { MatrixValidationIssue, validateMatrix } from "@/lib/exams/matrixValidation";

export function MatrixValidationSummary({ validation, onNavigate }: {
  validation: ReturnType<typeof validateMatrix>;
  onNavigate: (issue: MatrixValidationIssue) => void;
}) {
  return (
    <details id="matrix-validation-summary" tabIndex={-1} className="scroll-mt-40 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
      <summary className="cursor-pointer text-sm font-semibold text-slate-700">
        <ListChecks className="mr-2 inline-block h-4 w-4 align-text-bottom" />Kiểm tra cấu hình
        <span role="status" className="ml-2 text-xs font-normal text-slate-500">{validation.canFinalize ? "Đã đủ thông tin" : `${validation.issues.length} mục chưa hoàn tất`}</span>
      </summary>
      {validation.issues.length > 0 && (
        <>
          <p className="mt-3">Chọn một mục để đến ô cần bổ sung. Bạn vẫn có thể lưu hoặc xuất Word bản nháp.</p>
          <button type="button" onClick={() => onNavigate(validation.issues[0])} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-2 font-semibold text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">Đến mục đầu tiên<ArrowRight className="h-3.5 w-3.5" /></button>
          <ol className="mt-3 grid gap-2 lg:grid-cols-2">
            {validation.issues.map((issue) => (
              <li key={issue.id}>
                <button type="button" onClick={() => onNavigate(issue)} title={`${issue.location}\n${issue.hint}`} className="flex h-full w-full items-start gap-2 rounded-xl border border-slate-200 p-3 text-left transition hover:border-indigo-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{issue.message}</span>
                    <span className="mt-1 block text-slate-500">Vị trí: {issue.location}</span>
                    <span className="mt-1 block text-slate-600">{issue.hint}</span>
                    <span className="mt-2 inline-flex items-center gap-1 font-semibold text-indigo-700">Bổ sung / sửa ngay<ArrowRight className="h-3 w-3" /></span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      <div className="mt-4 border-t border-current/10 pt-3 text-slate-600">
        <h3 className="font-semibold">Lưu ý tham khảo</h3>
        <ul className="mt-1 space-y-1">{validation.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        <p className="mt-2 font-medium">Lưu nháp và xuất Word bản nháp vẫn khả dụng. Đủ 10 điểm không đồng nghĩa đề đã được duyệt chuyên môn.</p>
      </div>
    </details>
  );
}