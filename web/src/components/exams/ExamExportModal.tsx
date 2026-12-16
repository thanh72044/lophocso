"use client";

import { useMemo, useState } from "react";
import { buildExamVariantCodes } from "@/lib/exams/shuffleExam";
import {
  AlertCircle,
  Check,
  Download,
  FileText,
  Loader2,
  Lock,
  Shuffle,
  X,
} from "lucide-react";

const VARIANT_PRESETS = [1, 2, 4, 6, 8, 12] as const;

interface ExamExportModalProps {
  examId: string;
  examTitle: string;
  totalQuestions: number;
  targetQuestions: number;
  isPro: boolean;
  maxExamVariants: number;
  onClose: () => void;
}

export function ExamExportModal({
  examId,
  examTitle,
  totalQuestions,
  targetQuestions,
  isPro,
  maxExamVariants,
  onClose,
}: ExamExportModalProps) {
  const [variantCount, setVariantCount] = useState<number>(() =>
    Math.min(isPro ? 4 : 2, maxExamVariants)
  );
  const [startCode, setStartCode] = useState<number>(101);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleMcOptions, setShuffleMcOptions] = useState(true);
  const [shuffleTfStatements, setShuffleTfStatements] = useState(true);
  const [keepFirstCodeOriginal, setKeepFirstCodeOriginal] = useState(false);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [includeExplanations, setIncludeExplanations] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCodes = useMemo(
    () => buildExamVariantCodes(variantCount, startCode),
    [variantCount, startCode]
  );

  async function handleExport(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setExporting(true);

    try {
      const res = await fetch(`/api/exams/${examId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantCount,
          startCode,
          shuffleQuestions: variantCount > 1 ? shuffleQuestions : false,
          shuffleMcOptions: variantCount > 1 ? shuffleMcOptions : false,
          shuffleTfStatements: variantCount > 1 ? shuffleTfStatements : false,
          keepFirstCodeOriginal:
            variantCount === 1 ? true : keepFirstCodeOriginal,
          includeAnswerKey,
          includeExplanations,
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(
          data.error ?? "Không xuất được file Word đề thi. Vui lòng thử lại."
        );
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
      const plainMatch = /filename="([^"]+)"/i.exec(disposition);
      const fileName = utf8Match
        ? decodeURIComponent(utf8Match[1])
        : plainMatch
          ? plainMatch[1]
          : `de-thi-${variantCount}-ma-de.docx`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Lỗi kết nối khi xuất file Word đề thi."
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-export-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-zinc-950/50 p-4 backdrop-blur-[1px]"
    >
      <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-700">
              <Shuffle className="h-3.5 w-3.5" />
              Máy trộn đề &amp; xuất Word chuẩn in A4 (0đ AI)
            </p>
            <h2
              id="exam-export-title"
              className="mt-0.5 text-lg font-bold text-zinc-900"
            >
              Trộn mã đề &amp; Tải file Word Đề thi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại xuất đề thi"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleExport} className="space-y-4 px-6 py-5">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-xs font-medium text-orange-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Thông tin nhanh bộ câu hỏi */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-[#f7f8fa] px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-zinc-800">
              <FileText className="h-4 w-4 shrink-0 text-teal-700" />
              <span className="font-semibold">{examTitle}</span>
            </div>
            <span className="font-semibold text-teal-800">
              Đang có {totalQuestions} câu hỏi
              {targetQuestions > 0 ? ` / ${targetQuestions} câu theo Ma trận` : ""}
            </span>
          </div>

          {targetQuestions > 0 && totalQuestions < targetQuestions && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
              Bộ câu hỏi hiện có <strong>{totalQuestions}</strong> /{" "}
              <strong>{targetQuestions}</strong> câu dự kiến trong Ma trận. Thầy cô
              vẫn có thể xuất thử bản Word ngay bây giờ.
            </div>
          )}

          {/* Chọn số mã đề */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-zinc-800">
                Chọn số mã đề cần trộn
              </span>
              <span className="text-[11px] text-zinc-500">
                {isPro
                  ? "Tài khoản Pro / Admin: mở tối đa 12 mã đề sạch"
                  : `Gói Miễn phí: tối đa ${maxExamVariants} mã đề (có dòng chân trang nhỏ)`}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {VARIANT_PRESETS.map((count) => {
                const locked = count > maxExamVariants;
                const active = variantCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={locked}
                    onClick={() => setVariantCount(count)}
                    className={`relative flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-xs font-bold transition ${
                      active
                        ? "border-teal-600 bg-teal-600 text-white shadow-sm"
                        : locked
                          ? "cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-400"
                          : "border-zinc-200 bg-white text-zinc-800 hover:border-teal-300 hover:bg-teal-50/50"
                    }`}
                  >
                    <span>{count === 1 ? "1 (Gốc)" : `${count} mã`}</span>
                    {locked && (
                      <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-orange-600">
                        <Lock className="h-2.5 w-2.5" /> Pro
                      </span>
                    )}
                    {active && !locked && (
                      <Check className="mt-0.5 h-3 w-3 text-teal-100" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mã đề bắt đầu + xem trước */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-zinc-700">
              Mã đề bắt đầu
              <input
                type="number"
                min={1}
                max={9900}
                value={startCode}
                onChange={(e) =>
                  setStartCode(Math.max(1, Number(e.target.value) || 101))
                }
                className="desk-field mt-1"
              />
            </label>
            <div className="flex flex-col justify-center rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 px-3.5 py-2 text-xs">
              <span className="font-semibold text-zinc-500">
                Các mã đề sẽ xuất trong file Word:
              </span>
              <span className="mt-0.5 font-bold text-zinc-900">
                {previewCodes.map((c) => `Mã ${c}`).join(" · ")}
              </span>
            </div>
          </div>

          {/* Tùy chọn trộn câu & đáp án */}
          <div className="space-y-2 rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 p-4">
            <p className="text-xs font-bold text-zinc-800">
              Tùy chọn trộn câu hỏi &amp; bảng đáp án
            </p>

            {variantCount > 1 && (
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                  />
                  Đảo thứ tự câu trong từng phần
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                  <input
                    type="checkbox"
                    checked={shuffleMcOptions}
                    onChange={(e) => setShuffleMcOptions(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                  />
                  Đảo phương án A, B, C, D
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                  <input
                    type="checkbox"
                    checked={shuffleTfStatements}
                    onChange={(e) => setShuffleTfStatements(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                  />
                  Đảo 4 ý a, b, c, d (Đúng / Sai)
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                  <input
                    type="checkbox"
                    checked={keepFirstCodeOriginal}
                    onChange={(e) =>
                      setKeepFirstCodeOriginal(e.target.checked)
                    }
                    className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                  />
                  Giữ Mã {previewCodes[0]} theo thứ tự gốc
                </label>
              </div>
            )}

            <div className="grid gap-2 border-t border-zinc-200/80 pt-2.5 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                <input
                  type="checkbox"
                  checked={includeAnswerKey}
                  onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                />
                Kèm Bảng đáp án tổng hợp &amp; Hướng dẫn chấm
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                <input
                  type="checkbox"
                  disabled={!includeAnswerKey}
                  checked={includeAnswerKey && includeExplanations}
                  onChange={(e) => setIncludeExplanations(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500 disabled:opacity-40"
                />
                Kèm lời giải chi tiết ở phần đáp án
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4">
            <span className="text-[11px] text-zinc-500">
              Font Times New Roman 13pt · Khổ A4 chuẩn in · Tự nhúng hình ảnh minh họa.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="desk-button text-xs"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={exporting || totalQuestions === 0}
                className="desk-button desk-button-primary text-xs"
              >
                {exporting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang trộn &amp; tạo file Word...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 text-teal-300" />
                    Tải file Word Đề thi (.docx)
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

