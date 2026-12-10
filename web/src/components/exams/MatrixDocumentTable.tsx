import {
  COGNITIVE_LEVELS,
  QUESTION_TYPE_LABELS,
  calculateMatrixSummary,
  createTopicRow,
  formatScoreVi,
  getActiveQuestionTypes,
  getCognitiveLabels,
  getMatrixColumnLabel,
  getObjectiveQuestionTypes,
  getTopicLevelSummary,
  getTopicTypeLevelStats,
  type ExamMatrixConfig,
  type MatrixTopicRow,
} from "@/lib/exams/matrix";
import { normalizeDocumentProfile } from "@/lib/exams/documentProfile";
import { matrixFields } from "@/lib/exams/matrixFields";
import type { MatrixValidationIssue } from "@/lib/exams/matrixValidation";
import { MatrixFieldError, matrixFieldProps } from "./MatrixFieldFeedback";

export const documentInputClass =
  "document-input w-full min-w-0 rounded-sm border border-transparent bg-transparent px-2 py-2 text-sm text-slate-900 placeholder:text-slate-500 hover:border-paper-300 focus:border-chalk-400 focus:bg-chalk-50 focus:outline-chalk-600";
export const documentCellClass = "border border-paper-300 p-2 align-top";

export function MatrixDocumentTable({
  config,
  issues,
  onChange,
}: {
  config: ExamMatrixConfig;
  issues: readonly MatrixValidationIssue[];
  onChange: (config: ExamMatrixConfig) => void;
}) {
  const profile = normalizeDocumentProfile(
    config.documentProfile,
    config.standard
  );
  const types = getActiveQuestionTypes(config);
  const objectiveTypes = getObjectiveQuestionTypes(types);
  const hasEssay = types.includes("essay");
  const hasObjective = objectiveTypes.length > 0;
  const headerRows =
    types.length === 0 ? 2 : hasObjective ? 4 : 3;
  const labels = getCognitiveLabels(config.standard);
  const summary = calculateMatrixSummary(config);

  function changeRow(index: number, patch: Partial<MatrixTopicRow>) {
    onChange({
      ...config,
      topics: config.topics.map((row, i) =>
        i === index ? { ...row, ...patch } : row
      ),
    });
  }

  function addRow() {
    let index = config.topics.length + 1;
    while (config.topics.some((row) => row.id === `topic-${index}`)) index++;
    onChange({ ...config, topics: [...config.topics, createTopicRow(`topic-${index}`)] });
  }

  const cell = documentCellClass;
  const headCell = "border border-paper-300 p-1.5 align-middle font-bold";

  return (
    <section id="document-matrix" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-bold">{profile.labels.matrixTitle}</h3>
        <span className="font-sans text-xs text-slate-600">
          {config.standard === "cv7991"
            ? "Theo Phụ lục 1 — CV 7991/BGDĐT-GDTrH · Cuộn ngang để xem đầy đủ →"
            : "Theo Điều 7 — Thông tư 27/2020/TT-BGDĐT · Cuộn ngang để xem đầy đủ →"}
        </span>
      </div>

      <div
        {...matrixFieldProps(issues, matrixFields.table)}
        tabIndex={0}
        role="region"
        aria-label="Bảng Ma trận, cuộn ngang để xem đầy đủ"
        className="document-scroll relative overflow-x-auto border border-paper-300 focus:outline-chalk-600"
      >
        <MatrixFieldError issues={issues} fieldId={matrixFields.table} />
        <table className="w-full min-w-[980px] border-collapse text-center text-xs">
          <caption className="sr-only">
            Ma trận đề kiểm tra định kì có ô nhập chủ đề, nội dung và số câu theo mức độ đánh giá.
          </caption>
          <thead className="bg-paper-100">
            {/* Hàng 1: TT | Chủ đề/Chương | Nội dung/đơn vị kiến thức | Mức độ đánh giá | Tổng | Tỉ lệ % điểm */}
            <tr>
              <th rowSpan={headerRows} className={`${headCell} w-9`}>
                TT
              </th>
              <th rowSpan={headerRows} className={`${headCell} min-w-40`}>
                {profile.labels.topic}
              </th>
              <th rowSpan={headerRows} className={`${headCell} min-w-48`}>
                {profile.labels.content}
              </th>
              {types.length > 0 && (
                <th colSpan={types.length * 3} className={headCell}>
                  Mức độ đánh giá
                </th>
              )}
              <th
                colSpan={3}
                rowSpan={headerRows - 1}
                className={headCell}
              >
                Tổng
              </th>
              <th rowSpan={headerRows} className={`${headCell} w-16`}>
                Tỉ lệ % điểm
              </th>
              <th rowSpan={headerRows} className={`${headCell} w-9`}>
                <span className="sr-only">Thao tác</span>
              </th>
            </tr>

            {/* Hàng 2: TNKQ | Tự luận (khi có dạng câu hỏi) */}
            {types.length > 0 && (
              <tr>
                {hasObjective && (
                  <th colSpan={objectiveTypes.length * 3} className={headCell}>
                    TNKQ
                  </th>
                )}
                {hasEssay && (
                  <th
                    colSpan={3}
                    rowSpan={hasObjective ? 2 : 1}
                    className={headCell}
                  >
                    {getMatrixColumnLabel("essay", config.standard)}
                    <span className="mt-0.5 block text-[10px] font-normal text-slate-600">
                      Điểm riêng từng câu
                    </span>
                  </th>
                )}
              </tr>
            )}

            {/* Hàng 3: Nhiều lựa chọn | “Đúng – Sai” | Trả lời ngắn (chỉ khi có TNKQ) */}
            {hasObjective && (
              <tr>
                {objectiveTypes.map((type) => (
                  <th key={type} colSpan={3} className={headCell}>
                    {getMatrixColumnLabel(type, config.standard)}
                    <span className="mt-0.5 block text-[10px] font-normal text-slate-600">
                      {type === "multiple_choice" || type === "short_answer"
                        ? `${formatScoreVi(config.pointsPerQuestion[type])}đ/câu`
                        : "4 nhận định/câu"}
                    </span>
                  </th>
                ))}
              </tr>
            )}

            {/* Hàng cuối header: Biết | Hiểu | Vận dụng (hoặc Mức 1 | Mức 2 | Mức 3) */}
            <tr className="bg-paper-50">
              {types.flatMap((type) =>
                COGNITIVE_LEVELS.map((level) => (
                  <th key={`${type}-${level}`} className={`${headCell} font-semibold`}>
                    {labels[level].short}
                  </th>
                ))
              )}
              {COGNITIVE_LEVELS.map((level) => (
                <th
                  key={`total-${level}`}
                  className={`${headCell} bg-paper-100 font-semibold`}
                >
                  {labels[level].short}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {config.topics.map((row, index) => {
              const rowSummary = getTopicLevelSummary(
                row,
                config,
                summary.totalPoints
              );
              return (
                <tr key={row.id}>
                  <td className={`${cell} align-middle`}>{index + 1}</td>
                  <td className={`${cell} text-left`}>
                    <textarea
                      {...matrixFieldProps(issues, matrixFields.topicName(index))}
                      aria-label={`Chủ đề ${index + 1}`}
                      rows={2}
                      value={row.topic}
                      placeholder="Nhập chủ đề / chương"
                      onChange={(e) => changeRow(index, { topic: e.target.value })}
                      className={`${documentInputClass} resize-y font-semibold`}
                    />
                    <MatrixFieldError
                      issues={issues}
                      fieldId={matrixFields.topicName(index)}
                    />
                  </td>
                  <td className={`${cell} text-left`}>
                    <textarea
                      {...matrixFieldProps(issues, matrixFields.content(index))}
                      aria-label={`Nội dung chủ đề ${index + 1}`}
                      rows={2}
                      value={row.content}
                      placeholder="Nội dung / đơn vị kiến thức"
                      onChange={(e) => changeRow(index, { content: e.target.value })}
                      className={`${documentInputClass} resize-y`}
                    />
                    <MatrixFieldError
                      issues={issues}
                      fieldId={matrixFields.content(index)}
                    />
                  </td>
                  {types.flatMap((type) =>
                    COGNITIVE_LEVELS.map((level) => (
                      <td key={`${type}-${level}`} className={`${cell} align-middle`}>
                        {type === "multiple_choice" || type === "short_answer" ? (
                          <>
                            <input
                              {...matrixFieldProps(
                                issues,
                                matrixFields.count(index, type, level)
                              )}
                              aria-label={`Số câu ${QUESTION_TYPE_LABELS[type].short}, ${labels[level].short}, chủ đề ${index + 1}`}
                              type="number"
                              min={0}
                              step={1}
                              value={row.counts[type][level]}
                              onChange={(e) =>
                                changeRow(index, {
                                  counts: {
                                    ...row.counts,
                                    [type]: {
                                      ...row.counts[type],
                                      [level]: Math.max(
                                        0,
                                        Math.floor(Number(e.target.value) || 0)
                                      ),
                                    },
                                  },
                                })
                              }
                              className={`${documentInputClass} min-w-11 px-1 text-center`}
                            />
                            <MatrixFieldError
                              issues={issues}
                              fieldId={matrixFields.count(index, type, level)}
                            />
                          </>
                        ) : (
                          <span
                            title="Sửa ở Chi tiết câu và điểm thành phần bên dưới"
                            className="inline-block py-1"
                          >
                            {getTopicTypeLevelStats(row, type, config).levels[level]
                              .count || "—"}
                          </span>
                        )}
                      </td>
                    ))
                  )}
                  {COGNITIVE_LEVELS.map((level) => (
                    <td
                      key={`row-sum-${level}`}
                      className={`${cell} align-middle bg-paper-50/70 font-semibold`}
                    >
                      {rowSummary.levels[level].count || "0"}
                    </td>
                  ))}
                  <td className={`${cell} align-middle font-bold`}>
                    <div>{rowSummary.percent}%</div>
                    <div className="text-[10px] font-normal text-slate-500">
                      {formatScoreVi(rowSummary.totalPoints)}đ
                    </div>
                  </td>
                  <td className={`${cell} align-middle`}>
                    <button
                      type="button"
                      disabled={config.topics.length <= 1}
                      aria-label={`Xóa chủ đề ${index + 1}`}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Xóa chủ đề và phân bổ câu của dòng này?"
                          )
                        ) {
                          onChange({
                            ...config,
                            topics: config.topics.filter((_, i) => i !== index),
                          });
                        }
                      }}
                      className="min-h-9 min-w-9 rounded-sm px-2 py-1 text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-30"
                    >
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>

          {/* 3 hàng tổng kết chuẩn Phụ lục 1: Tổng số câu / Tổng số điểm / Tỉ lệ % */}
          <tfoot className="bg-paper-50 font-bold">
            <tr>
              <td colSpan={3} className={`${cell} align-middle text-left`}>
                Tổng số câu
              </td>
              {types.flatMap((type) =>
                COGNITIVE_LEVELS.map((level) => (
                  <td
                    key={`sum-cnt-${type}-${level}`}
                    className={`${cell} align-middle`}
                  >
                    {summary.byTypeAndLevel[type][level].count}
                  </td>
                ))
              )}
              {COGNITIVE_LEVELS.map((level) => (
                <td
                  key={`sum-lvl-cnt-${level}`}
                  className={`${cell} align-middle bg-paper-100`}
                >
                  {summary.byLevel[level].count}
                </td>
              ))}
              <td className={`${cell} align-middle bg-paper-100`}>
                {summary.totalQuestions} câu
              </td>
              <td className={cell} />
            </tr>
            <tr>
              <td colSpan={3} className={`${cell} align-middle text-left`}>
                Tổng số điểm
              </td>
              {types.map((type) => (
                <td
                  key={`sum-pts-${type}`}
                  colSpan={3}
                  className={`${cell} align-middle`}
                >
                  {formatScoreVi(summary.byType[type].points)}
                </td>
              ))}
              {COGNITIVE_LEVELS.map((level) => (
                <td
                  key={`sum-lvl-pts-${level}`}
                  className={`${cell} align-middle bg-paper-100`}
                >
                  {formatScoreVi(summary.byLevel[level].points)}
                </td>
              ))}
              <td className={`${cell} align-middle bg-paper-100`}>
                {formatScoreVi(summary.totalPoints)}
              </td>
              <td className={cell} />
            </tr>
            <tr>
              <td colSpan={3} className={`${cell} align-middle text-left`}>
                Tỉ lệ %
              </td>
              {types.map((type) => (
                <td
                  key={`sum-pct-${type}`}
                  colSpan={3}
                  className={`${cell} align-middle`}
                >
                  {summary.byType[type].percent}%
                </td>
              ))}
              {COGNITIVE_LEVELS.map((level) => (
                <td
                  key={`sum-lvl-pct-${level}`}
                  className={`${cell} align-middle bg-paper-100`}
                >
                  {summary.byLevel[level].percent}%
                </td>
              ))}
              <td className={`${cell} align-middle bg-paper-100`}>
                {summary.totalPoints > 0 ? "100%" : "0%"}
              </td>
              <td className={cell} />
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          id={matrixFields.addTopic}
          type="button"
          onClick={addRow}
          className="desk-button font-sans text-xs"
        >
          + Thêm dòng nội dung
        </button>
        <p className="text-sm font-bold">
          Tổng: {formatScoreVi(summary.totalPoints)} / 10 điểm
        </p>
      </div>

      <div className="space-y-1 text-xs text-slate-600">
        <p>
          {summary.totalQuestions} câu độc lập / {summary.totalItems} đơn vị đánh giá.{" "}
          {COGNITIVE_LEVELS.map(
            (level) => `${labels[level].short}: ${summary.byLevel[level].percent}%`
          ).join(" · ")}
        </p>
        {config.standard === "cv7991" ? (
          <p className="italic text-slate-500">
            Chú thích (Phụ lục 1 — CV 7991): Dạng “Đúng – Sai” mỗi câu gồm 4 ý (nhận định); môn không dùng Trả lời ngắn thì chuyển điểm sang “Đúng – Sai”. Tỉ lệ tham khảo: Nhiều lựa chọn (~30%), “Đúng – Sai” (~20%), Trả lời ngắn (~20%), Tự luận (~30%); Biết (~40%), Hiểu (~30%), Vận dụng (~30%).
          </p>
        ) : (
          <p className="italic text-slate-500">
            Lưu ý (Điều 7 — TT 27/2020): Đề kiểm tra định kì Tiểu học gồm 3 mức (Mức 1, Mức 2, Mức 3); thang điểm 10, không cho điểm thập phân trên tổng điểm bài kiểm tra.
          </p>
        )}
      </div>
    </section>
  );
}
