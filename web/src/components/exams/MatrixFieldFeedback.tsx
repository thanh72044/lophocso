import type { MatrixValidationIssue } from "@/lib/exams/matrixValidation";

export const matrixFieldClassName = "scroll-mt-40 aria-invalid:border-red-400 aria-invalid:bg-red-50 aria-invalid:focus:border-red-500";

function fieldIssues(issues: readonly MatrixValidationIssue[], fieldId: string) {
  return issues.filter((issue) => issue.target.fieldId === fieldId || issue.relatedFieldIds?.includes(fieldId));
}

export function matrixFieldProps(issues: readonly MatrixValidationIssue[], fieldId: string) {
  const matches = fieldIssues(issues, fieldId);
  return {
    id: fieldId,
    "aria-invalid": matches.length > 0 ? true : undefined,
    "aria-describedby": matches.length > 0 ? `${fieldId}-error` : undefined,
    title: matches.length > 0 ? matches.map((issue) => `${issue.location}: ${issue.message} ${issue.hint}`).join("\n") : undefined,
  } as const;
}

export function MatrixFieldError({ issues, fieldId }: { issues: readonly MatrixValidationIssue[]; fieldId: string }) {
  const matches = fieldIssues(issues, fieldId);
  if (!matches.length) return null;
  return (
    <span id={`${fieldId}-error`} className="mt-1 block text-xs font-normal text-red-700">
      {matches.map((issue) => <span key={issue.id} className="block">{issue.message} {issue.hint}</span>)}
    </span>
  );
}