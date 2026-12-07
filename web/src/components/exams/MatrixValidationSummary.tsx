import { ArrowRight, ListChecks } from "lucide-react";
import type { MatrixValidationIssue, validateMatrix } from "@/lib/exams/matrixValidation";

export function MatrixValidationSummary({ validation, onNavigate }: {
  validation: ReturnType<typeof validateMatrix>;
  onNavigate: (issue: MatrixValidationIssue) => void;
}) {
  return (
    <section id="matrix-validation-summary" tabIndex={-1} className={`scroll-mt-40 rounded-2xl border p-4 text-xs ${validation.canFinalize ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-amber-300 bg-amber-50 text-amber-950"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-bold"><ListChecks className="h-4 w-4 shrink-0" />{validation.canFinalize ? "Đủ điều kiện kiểm tra cấu hình ma trận" : "Bản nháp — cần bổ sung trước khi hoàn thiện"}</h2>
        <span role="status" aria-live="polite">{validation.issues.length > 0 ? `Còn ${validation.issues.length} mục cần bổ sung / sửa` : "Không còn lỗi cấu hình"}</span>
      </div>
      {validation.issues.length > 0 && (
        <>
          <p className="mt-2">Bấm vào cảnh báo để mở đúng tab/phần chi tiết và đặt con trỏ tại mục cần sửa. Ô thiếu có viền đỏ và hướng dẫn ngay bên dưới; di chuột để xem thêm.</p>
          <button type="button" onClick={() => onNavigate(validation.issues[0])} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-2 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">Bổ sung mục đầu tiên<ArrowRight className="h-3.5 w-3.5" /></button>
          <ol className="mt-3 grid gap-2 lg:grid-cols-2">
            {validation.issues.map((issue) => (
              <li key={issue.id}>
                <button type="button" onClick={() => onNavigate(issue)} title={`${issue.location}\n${issue.hint}`} className="flex h-full w-full items-start gap-2 rounded-xl border border-amber-200 bg-white/80 p-3 text-left transition hover:border-amber-500 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{issue.message}</span>
                    <span className="mt-1 block text-amber-800">Vị trí: {issue.location}</span>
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
        <h3 className="font-semibold">Lưu ý chung (không phải ô còn thiếu)</h3>
        <ul className="mt-1 space-y-1">{validation.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        <p className="mt-2 font-medium">Lưu nháp và xuất Word bản nháp vẫn khả dụng. Đủ 10 điểm không đồng nghĩa đề đã được duyệt chuyên môn.</p>
      </div>
    </section>
  );
}