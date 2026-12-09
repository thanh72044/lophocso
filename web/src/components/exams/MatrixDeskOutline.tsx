import {
  COGNITIVE_LEVELS,
  calculateMatrixSummary,
  formatScoreVi,
  getCognitiveLabels,
  type ExamMatrixConfig,
} from "@/lib/exams/matrix";
import { normalizeDocumentProfile } from "@/lib/exams/documentProfile";

/** Mục lục chỉ điều hướng trong tài liệu, không thêm bước nhập liệu. */
export function MatrixDeskOutline({ config }: { config: ExamMatrixConfig }) {
  const profile = normalizeDocumentProfile(config.documentProfile, config.standard);
  const summary = calculateMatrixSummary(config);
  const labels = getCognitiveLabels(config.standard);
  const sections = [
    { id: "document-overview", label: "Thông tin bài kiểm tra", visible: true },
    { id: "document-matrix", label: "Ma trận", visible: true },
    { id: "document-specification", label: "Bản đặc tả", visible: profile.sections.specification },
    { id: "document-guidance", label: "Căn cứ áp dụng", visible: profile.sections.guidance },
    { id: "document-review", label: "Rà soát hồ sơ", visible: true },
  ].filter((section) => section.visible);

  return (
    <aside aria-label="Mục lục và phân bổ hồ sơ" className="hidden min-w-0 space-y-7 xl:sticky xl:top-28 xl:block">
      <div>
        <p className="desk-kicker">Trong tài liệu</p>
        <nav aria-label="Mục lục tài liệu" className="mt-3 border-l border-paper-300">
          {sections.map((section, index) => (
            <a key={section.id} href={`#${section.id}`} className="flex min-h-11 items-center gap-3 border-l-2 border-transparent py-2 pr-2 pl-3 text-sm text-slate-600 transition-colors hover:border-chalk-600 hover:text-chalk-800">
              <span aria-hidden="true" className="font-mono text-xs text-chalk-600">0{index + 1}</span>{section.label}
            </a>
          ))}
        </nav>
      </div>
      <section className="border-y border-paper-300 py-5" aria-label="Phân bổ hiện tại">
        <p className="desk-kicker">Phân bổ hiện tại</p>
        <p className="mt-3 font-editorial text-3xl text-chalk-900">{formatScoreVi(summary.totalPoints)} <span className="font-sans text-sm text-slate-600">/ 10 điểm</span></p>
        <p className="mt-1 text-xs leading-5 text-slate-600">{summary.totalQuestions} câu độc lập<br />{summary.totalItems} đơn vị đánh giá</p>
        <dl className="mt-4 space-y-2 text-xs">{COGNITIVE_LEVELS.map((level) => <div key={level} className="flex justify-between gap-2"><dt className="text-slate-600">{labels[level].short}</dt><dd className="font-semibold tabular-nums text-chalk-800">{summary.byLevel[level].percent}%</dd></div>)}</dl>
      </section>
      <div className="text-xs leading-6 text-slate-600">
        <p className="font-semibold text-chalk-800">{profile.orientation === "landscape" ? "A4 ngang" : "A4 dọc"} · Word chỉnh sửa được</p>
        <p className="mt-2">Bản xem web không phân trang y hệt Word. Đủ 10 điểm chưa thay cho duyệt chuyên môn.</p>
      </div>
    </aside>
  );
}