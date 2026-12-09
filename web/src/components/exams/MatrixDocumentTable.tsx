import {
  COGNITIVE_LEVELS, QUESTION_TYPE_LABELS, calculateMatrixSummary, createTopicRow, formatScoreVi,
  getActiveQuestionTypes, getCognitiveLabels, getTopicTypeLevelStats, type ExamMatrixConfig, type MatrixTopicRow,
} from "@/lib/exams/matrix";
import { normalizeDocumentProfile } from "@/lib/exams/documentProfile";
import { matrixFields } from "@/lib/exams/matrixFields";
import type { MatrixValidationIssue } from "@/lib/exams/matrixValidation";
import { MatrixFieldError, matrixFieldProps } from "./MatrixFieldFeedback";

export const documentInputClass = "document-input w-full min-w-0 rounded-sm border border-transparent bg-transparent px-2 py-2 text-sm text-slate-900 placeholder:text-slate-500 hover:border-paper-300 focus:border-chalk-400 focus:bg-chalk-50 focus:outline-chalk-600";
export const documentCellClass = "border border-paper-300 p-2 align-top";

export function MatrixDocumentTable({ config, issues, onChange }: {
  config: ExamMatrixConfig;
  issues: readonly MatrixValidationIssue[];
  onChange: (config: ExamMatrixConfig) => void;
}) {
  const profile = normalizeDocumentProfile(config.documentProfile, config.standard);
  const types = getActiveQuestionTypes(config);
  const labels = getCognitiveLabels(config.standard);
  const summary = calculateMatrixSummary(config);
  function changeRow(index: number, patch: Partial<MatrixTopicRow>) {
    onChange({ ...config, topics: config.topics.map((row, i) => i === index ? { ...row, ...patch } : row) });
  }
  function addRow() {
    let index = config.topics.length + 1;
    while (config.topics.some((row) => row.id === `topic-${index}`)) index++;
    onChange({ ...config, topics: [...config.topics, createTopicRow(`topic-${index}`)] });
  }
  const cell = documentCellClass;
  return (
    <section id="document-matrix" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-bold">{profile.labels.matrixTitle}</h3><span className="font-sans text-xs text-slate-600">Bảng rộng · Vuốt hoặc cuộn ngang để xem →</span></div>
      <div {...matrixFieldProps(issues, matrixFields.table)} tabIndex={0} role="region" aria-label="Bảng Ma trận, cuộn ngang để xem đầy đủ" className="document-scroll relative overflow-x-auto border border-paper-300 focus:outline-chalk-600">
        <MatrixFieldError issues={issues} fieldId={matrixFields.table} />
        <table className="w-full min-w-[760px] border-collapse text-center text-xs">
          <caption className="sr-only">Ma trận có ô nhập nội dung và số câu; bảng rộng có thể cuộn ngang.</caption>
          <thead className="bg-paper-100">
            <tr><th rowSpan={2} className={cell}>TT</th><th rowSpan={2} className={`${cell} min-w-52`}>{profile.labels.topic}</th>
              {types.map((type) => <th key={type} colSpan={3} className={cell}>{QUESTION_TYPE_LABELS[type].short}<span className="mt-1 block font-normal">{type === "multiple_choice" || type === "short_answer" ? `${formatScoreVi(config.pointsPerQuestion[type])}đ/câu` : "Điểm riêng từng câu"}</span></th>)}
              <th rowSpan={2} className={cell}>Tổng câu</th><th rowSpan={2} className={cell}>Điểm</th><th rowSpan={2} className={cell}><span className="sr-only">Thao tác</span></th>
            </tr>
            <tr>{types.flatMap((type) => COGNITIVE_LEVELS.map((level) => <th key={`${type}-${level}`} className={cell}>{labels[level].short}</th>))}</tr>
          </thead>
          <tbody>{config.topics.map((row, index) => <tr key={row.id}>
            <td className={cell}>{index + 1}</td>
            <td className={`${cell} text-left`}>
              <textarea {...matrixFieldProps(issues, matrixFields.topicName(index))} aria-label={`Chủ đề ${index + 1}`} rows={2} value={row.topic} placeholder="Nhập chủ đề / chương" onChange={(e) => changeRow(index, { topic: e.target.value })} className={`${documentInputClass} resize-y font-semibold`} />
              <MatrixFieldError issues={issues} fieldId={matrixFields.topicName(index)} />
              <textarea {...matrixFieldProps(issues, matrixFields.content(index))} aria-label={`Nội dung chủ đề ${index + 1}`} rows={2} value={row.content} placeholder="Nội dung / đơn vị kiến thức" onChange={(e) => changeRow(index, { content: e.target.value })} className={`${documentInputClass} resize-y`} />
              <MatrixFieldError issues={issues} fieldId={matrixFields.content(index)} />
            </td>
            {types.flatMap((type) => COGNITIVE_LEVELS.map((level) => <td key={`${type}-${level}`} className={cell}>
              {type === "multiple_choice" || type === "short_answer" ? <>
                <input {...matrixFieldProps(issues, matrixFields.count(index, type, level))} aria-label={`Số câu ${QUESTION_TYPE_LABELS[type].short}, ${labels[level].short}, chủ đề ${index + 1}`} type="number" min={0} step={1} value={row.counts[type][level]} onChange={(e) => changeRow(index, { counts: { ...row.counts, [type]: { ...row.counts[type], [level]: Math.max(0, Math.floor(Number(e.target.value) || 0)) } } })} className={`${documentInputClass} min-w-12 text-center`} />
                <MatrixFieldError issues={issues} fieldId={matrixFields.count(index, type, level)} />
              </> : <span title="Sửa ở Chi tiết câu và điểm thành phần bên dưới">{getTopicTypeLevelStats(row, type, config).levels[level].count || "—"}</span>}
            </td>))}
            <td className={cell}>{summary.topicTotals[row.id]?.count ?? 0}</td><td className={`${cell} font-bold`}>{formatScoreVi(summary.topicTotals[row.id]?.points ?? 0)}</td>
            <td className={cell}><button type="button" disabled={config.topics.length <= 1} aria-label={`Xóa chủ đề ${index + 1}`} onClick={() => { if (window.confirm("Xóa chủ đề và phân bổ câu của dòng này?")) onChange({ ...config, topics: config.topics.filter((_, i) => i !== index) }); }} className="min-h-9 min-w-9 rounded-sm px-2 py-1 text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-30">×</button></td>
          </tr>)}</tbody>
          <tfoot className="bg-paper-50 font-bold"><tr><td colSpan={2} className={cell}>Tổng đơn vị đánh giá</td>{types.flatMap((type) => COGNITIVE_LEVELS.map((level) => <td key={`${type}-${level}`} className={cell}>{summary.byTypeAndLevel[type][level].count}</td>))}<td className={cell}>{summary.totalQuestions}</td><td className={cell}>{formatScoreVi(summary.totalPoints)}</td><td className={cell} /></tr></tfoot>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2"><button id={matrixFields.addTopic} type="button" onClick={addRow} className="desk-button font-sans text-xs">+ Thêm dòng nội dung</button><p className="text-sm font-bold">Tổng: {formatScoreVi(summary.totalPoints)} / 10 điểm</p></div>
      <p className="text-xs text-slate-600">{summary.totalQuestions} câu độc lập / {summary.totalItems} đơn vị đánh giá. {COGNITIVE_LEVELS.map((level) => `${labels[level].short}: ${summary.byLevel[level].percent}%`).join(" · ")}</p>
    </section>
  );
}