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
  const profile = normalizeDocumentProfile(
    config.documentProfile,
    config.standard
  );
  const summary = calculateMatrixSummary(config);
  const labels = getCognitiveLabels(config.standard);
  const sections = [
    { id: "document-overview", label: "Thông tin bài kiểm tra", visible: true },
    { id: "document-matrix", label: "Ma trận", visible: true },
    {
      id: "document-specification",
      label: "Bản đặc tả",
      visible: profile.sections.specification,
    },
    {
      id: "document-guidance",
      label: "Căn cứ áp dụng",
      visible: profile.sections.guidance,
    },
    { id: "document-review", label: "Rà soát hồ sơ", visible: true },
  ].filter((section) => section.visible);

  return (
    <aside
      aria-label="Mục lục và phân bổ hồ sơ"
      className="hidden min-w-0 space-y-4 xl:sticky xl:top-20 xl:block"
    >
      <div className="bento-card p-4">
        <p className="desk-kicker">Trong tài liệu</p>
        <nav aria-label="Mục lục tài liệu" className="mt-2.5 space-y-0.5">
          {sections.map((section, index) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="flex min-h-9 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-teal-50 hover:text-teal-800"
            >
              <span
                aria-hidden="true"
                className="font-mono text-[11px] font-bold text-teal-600"
              >
                0{index + 1}
              </span>
              {section.label}
            </a>
          ))}
        </nav>
      </div>

      <section className="bento-card p-4" aria-label="Phân bổ hiện tại">
        <p className="desk-kicker">Phân bổ hiện tại</p>
        <p className="mt-2 text-2xl font-extrabold tracking-tight text-zinc-900">
          {formatScoreVi(summary.totalPoints)}{" "}
          <span className="text-xs font-medium text-zinc-500">/ 10 điểm</span>
        </p>
        <p className="mt-1 text-xs leading-5 text-zinc-500">
          {summary.totalQuestions} câu độc lập
          <br />
          {summary.totalItems} đơn vị đánh giá
        </p>
        <dl className="mt-3 space-y-1.5 border-t border-zinc-100 pt-3 text-xs">
          {COGNITIVE_LEVELS.map((level) => (
            <div key={level} className="flex justify-between gap-2">
              <dt className="text-zinc-500">{labels[level].short}</dt>
              <dd className="font-semibold tabular-nums text-teal-800">
                {summary.byLevel[level].percent}%
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 text-xs leading-5 text-zinc-500">
        <p className="font-semibold text-zinc-800">
          {profile.orientation === "landscape" ? "A4 ngang" : "A4 dọc"} · Word
          chỉnh sửa được
        </p>
        <p className="mt-1.5">
          Bản xem web không phân trang y hệt Word. Đủ 10 điểm chưa thay cho
          duyệt chuyên môn.
        </p>
      </div>
    </aside>
  );
}
