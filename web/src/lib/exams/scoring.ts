import type { TrueFalseScoring } from "./matrix";

/** Câu bỏ trống giữ null, không được chuyển thành false trước khi chấm. */
export function scoreTrueFalse4(
  choices: readonly (boolean | null)[],
  correct: readonly boolean[],
  policy: TrueFalseScoring,
  maxPoints: number,
  statementPoints?: readonly number[]
): number {
  if (policy !== "per_statement" && policy !== "progressive") throw new Error("Chưa xác nhận cách chấm Đúng/Sai hợp lệ.");
  if (choices.length !== 4 || correct.length !== 4 || correct.some((v) => typeof v !== "boolean") || choices.some((v) => v !== null && typeof v !== "boolean")) throw new Error("Câu Đúng/Sai phải có đúng 4 lựa chọn và 4 đáp án hợp lệ.");
  if (!Number.isFinite(maxPoints) || maxPoints <= 0 || maxPoints > 10) throw new Error("Điểm tối đa không hợp lệ.");
  const matches = correct.map((answer, i) => choices[i] !== null && choices[i] === answer);
  if (policy === "progressive") {
    const ratios = [0, 0.1, 0.25, 0.5, 1];
    return Number((maxPoints * ratios[matches.filter(Boolean).length]).toFixed(2));
  }
  if (!statementPoints || statementPoints.length !== 4 || statementPoints.some((v) => !Number.isFinite(v) || v <= 0) || Math.abs(statementPoints.reduce((a, b) => a + b, 0) - maxPoints) > 0.000001) throw new Error("Tổng điểm 4 ý phải bằng điểm tối đa của câu.");
  return Number(statementPoints.reduce((sum, points, i) => sum + (matches[i] ? points : 0), 0).toFixed(2));
}