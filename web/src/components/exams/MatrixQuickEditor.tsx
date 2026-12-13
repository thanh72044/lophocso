import Link from "next/link";
import {
  COGNITIVE_LEVELS,
  ASSESSMENT_PERIOD_LABELS,
  TRUE_FALSE_SCORING_LABELS,
  calculateMatrixSummary,
  formatScoreVi,
  getActiveQuestionTypes,
  getCognitiveLabels,
  getMatrixColumnLabel,
  getObjectiveQuestionTypes,
  getTopicTypeLevelStats,
  type AssessmentPeriod,
  type TrueFalseScoring,
  type MatrixTopicRow,
} from "@/lib/exams/matrix";
import { normalizeDocumentProfile } from "@/lib/exams/documentProfile";
import { ASSESSMENT_SOURCES, getAssessmentNotes } from "@/lib/exams/assessmentRules";
import type { MatrixDraft } from "@/lib/exams/matrixTemplates";
import type { MatrixValidationIssue } from "@/lib/exams/matrixValidation";
import { matrixFields } from "@/lib/exams/matrixFields";
import {
  getClassEffectiveGrade,
  getClassesForStandard,
  getGradeOptionsForMatrix,
  getSubjectOptionsForMatrix,
  type TeacherClassOption,
} from "@/lib/profile/teachingDefaults";
import { MatrixFieldError, matrixFieldProps } from "./MatrixFieldFeedback";
import { MatrixQuestionDetails } from "./MatrixQuestionDetails";
import {
  MatrixDocumentTable,
  documentInputClass as inputClass,
  documentCellClass as cell,
} from "./MatrixDocumentTable";

/** Ô nhập nằm ngay trong khung tài liệu; không lưu HTML từ contentEditable. */
export function MatrixQuickEditor({
  draft,
  issues,
  onChange,
  onAdvanced,
  schoolName = "",
  teacherName = "",
  classes = [],
  onEditTeacherInfo,
}: {
  draft: MatrixDraft;
  issues: readonly MatrixValidationIssue[];
  onChange: (draft: MatrixDraft) => void;
  onAdvanced: () => void;
  schoolName?: string;
  teacherName?: string;
  classes?: readonly TeacherClassOption[];
  onEditTeacherInfo?: () => void;
}) {
  const { matrix } = draft;
  const profile = normalizeDocumentProfile(
    matrix.documentProfile,
    matrix.standard
  );
  const labels = getCognitiveLabels(matrix.standard);
  const types = getActiveQuestionTypes(matrix);
  const objectiveTypes = getObjectiveQuestionTypes(types);
  const hasObjective = objectiveTypes.length > 0;
  const hasEssay = types.includes("essay");
  const specHeaderRows = types.length === 0 ? 1 : hasObjective ? 4 : 3;
  const summary = calculateMatrixSummary(matrix);
  const standardClasses = getClassesForStandard(classes, matrix.standard);
  const { grades, restrictedToClasses } = getGradeOptionsForMatrix(
    matrix.standard,
    classes,
    draft.grade
  );
  const subjects = getSubjectOptionsForMatrix(
    matrix.standard,
    draft.grade,
    draft.subject
  );
  const showClassSelector =
    standardClasses.length > 0 || Boolean(matrix.linkedClass?.name);
  const selectedClassValue = (() => {
    if (!matrix.linkedClass?.name) return "";
    const matched = standardClasses.find(
      (cls) =>
        (matrix.linkedClass?.id && cls.id === matrix.linkedClass.id) ||
        cls.name.trim().toLowerCase() ===
          matrix.linkedClass!.name.trim().toLowerCase()
    );
    return matched ? matched.id : `legacy:${matrix.linkedClass.name}`;
  })();

  function handleSelectClass(nextVal: string) {
    if (!nextVal) {
      const rest = { ...matrix };
      delete rest.linkedClass;
      change({ ...draft, matrix: rest });
      return;
    }
    const picked = standardClasses.find((cls) => cls.id === nextVal);
    if (!picked) return;
    const effectiveGrade = getClassEffectiveGrade(picked);
    change({
      ...draft,
      grade: effectiveGrade || draft.grade,
      matrix: {
        ...matrix,
        linkedClass: { id: picked.id, name: picked.name.trim() },
      },
    });
  }

  function handleSelectGrade(nextGrade: string) {
    if (!standardClasses.length) {
      change({ ...draft, grade: nextGrade });
      return;
    }
    const matching = nextGrade
      ? standardClasses.filter((cls) => {
          const g = getClassEffectiveGrade(cls);
          return !g || g === nextGrade;
        })
      : [];
    const currentStillMatches =
      matrix.linkedClass?.id &&
      matching.some((cls) => cls.id === matrix.linkedClass?.id);
    let nextMatrix = matrix;
    if (!currentStillMatches) {
      if (matching.length === 1) {
        nextMatrix = {
          ...matrix,
          linkedClass: { id: matching[0].id, name: matching[0].name.trim() },
        };
      } else if (matrix.linkedClass) {
        const rest = { ...matrix };
        delete rest.linkedClass;
        nextMatrix = rest;
      }
    }
    change({ ...draft, grade: nextGrade, matrix: nextMatrix });
  }

  function change(next: MatrixDraft) {
    onChange({
      ...next,
      matrix: {
        ...next.matrix,
        reviewStatus: "draft",
        ...(next.matrix.starterTemplate
          ? {
            starterTemplate: {
              ...next.matrix.starterTemplate,
              contentReviewed: false,
            },
          }
          : {}),
      },
    });
  }

  function changeRow(index: number, patch: Partial<MatrixTopicRow>) {
    change({
      ...draft,
      matrix: {
        ...matrix,
        topics: matrix.topics.map((row, i) =>
          i === index ? { ...row, ...patch } : row
        ),
      },
    });
  }

  const headCell = "border border-paper-300 p-1.5 align-middle font-bold text-center";

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <p>Bấm vào ô để nhập hoặc dán. Tổng câu và điểm tự cập nhật.</p>
        <span className="border-l-2 border-ochre-400 pl-2 font-semibold text-chalk-800">
          {profile.orientation === "landscape" ? "A4 ngang" : "A4 dọc"} · Không tốn lượt AI
        </span>
      </div>

      <article
        aria-label="Hồ sơ Ma trận và Bản đặc tả có thể điền"
        data-orientation={profile.orientation}
        className="document-paper mx-auto min-w-0 space-y-8 border border-paper-300 bg-white p-3 text-slate-900 sm:p-8 lg:p-10"
        style={{
          fontFamily: '"Times New Roman", serif',
          maxWidth: profile.orientation === "landscape" ? "297mm" : "210mm",
        }}
      >
        <header
          id="document-overview"
          className="space-y-3 border-b border-paper-300 pb-6 text-center"
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            <p className="text-sm font-bold uppercase">
              {schoolName || "TRƯỜNG …………………………"}
            </p>
            {onEditTeacherInfo && (
              <button
                type="button"
                onClick={onEditTeacherInfo}
                className="rounded-md border border-paper-300 bg-paper-50 px-2 py-0.5 font-sans text-[11px] font-semibold text-chalk-700 transition hover:bg-chalk-50"
              >
                Sửa Trường / GV
              </button>
            )}
          </div>
          <h2 className="text-lg font-bold sm:text-xl">
            {profile.labels.documentTitle}
          </h2>
          <input
            {...matrixFieldProps(issues, matrixFields.title)}
            aria-label="Tên bài kiểm tra"
            value={draft.title}
            onChange={(e) => change({ ...draft, title: e.target.value })}
            placeholder="Tên bài kiểm tra"
            className={`${inputClass} text-center font-bold`}
          />
          <MatrixFieldError issues={issues} fieldId={matrixFields.title} />
          <div
            className={`grid gap-2 text-left ${
              showClassSelector ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"
            }`}
          >
            <label className="text-xs text-slate-600">
              Môn học
              <select
                {...matrixFieldProps(issues, matrixFields.subject)}
                value={draft.subject}
                onChange={(e) => change({ ...draft, subject: e.target.value })}
                className={inputClass}
              >
                <option value="">Chọn môn học</option>
                {subjects.map((subject) => (
                  <option key={subject}>{subject}</option>
                ))}
              </select>
              <MatrixFieldError issues={issues} fieldId={matrixFields.subject} />
            </label>
            <label className="text-xs text-slate-600">
              <span className="flex items-center justify-between gap-1">
                <span>Khối lớp</span>
                {restrictedToClasses && (
                  <Link
                    href="/classes"
                    className="font-sans text-[10px] font-semibold text-teal-700 hover:underline"
                  >
                    + Thêm lớp
                  </Link>
                )}
              </span>
              <select
                {...matrixFieldProps(issues, matrixFields.grade)}
                value={draft.grade}
                onChange={(e) => handleSelectGrade(e.target.value)}
                className={inputClass}
              >
                <option value="">Chọn khối lớp</option>
                {grades.map((grade) => (
                  <option key={grade}>{grade}</option>
                ))}
              </select>
              <MatrixFieldError issues={issues} fieldId={matrixFields.grade} />
            </label>
            {showClassSelector && (
              <label className="text-xs text-slate-600">
                Lớp áp dụng
                <select
                  aria-label="Lớp áp dụng"
                  value={selectedClassValue}
                  onChange={(e) => handleSelectClass(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Dùng chung cả khối</option>
                  {selectedClassValue.startsWith("legacy:") &&
                    matrix.linkedClass?.name && (
                      <option value={selectedClassValue}>
                        {matrix.linkedClass.name}
                      </option>
                    )}
                  {standardClasses.map((cls) => {
                    const effectiveGrade = getClassEffectiveGrade(cls);
                    return (
                      <option key={cls.id} value={cls.id}>
                        {effectiveGrade
                          ? `${cls.name} (${effectiveGrade})`
                          : cls.name}
                      </option>
                    );
                  })}
                </select>
              </label>
            )}
            <label className="text-xs text-slate-600">
              Thời gian (phút)
              <input
                {...matrixFieldProps(issues, matrixFields.duration)}
                type="number"
                min={5}
                max={180}
                value={draft.durationMinutes}
                onChange={(e) =>
                  change({ ...draft, durationMinutes: Number(e.target.value) })
                }
                className={inputClass}
              />
              <MatrixFieldError issues={issues} fieldId={matrixFields.duration} />
            </label>
          </div>
          <label className="mx-auto block max-w-sm text-xs text-slate-600">
            Thời điểm kiểm tra
            <select
              {...matrixFieldProps(issues, matrixFields.period)}
              value={matrix.assessmentPeriod}
              onChange={(e) =>
                change({
                  ...draft,
                  matrix: {
                    ...matrix,
                    assessmentPeriod: e.target.value as AssessmentPeriod,
                  },
                })
              }
              className={inputClass}
            >
              {Object.entries(ASSESSMENT_PERIOD_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <MatrixFieldError issues={issues} fieldId={matrixFields.period} />
          </label>
        </header>

        <MatrixDocumentTable
          config={matrix}
          issues={issues}
          onChange={(next) => change({ ...draft, matrix: next })}
        />

        {profile.sections.specification && (
          <section id="document-specification" className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-bold">{profile.labels.specificationTitle}</h3>
              <span className="font-sans text-xs text-slate-600">
                {matrix.standard === "cv7991"
                  ? "Theo Phụ lục 2 — CV 7991/BGDĐT-GDTrH"
                  : "Đặc tả yêu cầu cần đạt theo Mức 1–2–3"}
              </span>
            </div>
            <div
              tabIndex={0}
              role="region"
              aria-label="Bảng Bản đặc tả, cuộn ngang để xem đầy đủ"
              className="document-scroll relative overflow-x-auto border border-paper-300"
            >
              <table className="w-full min-w-[960px] border-collapse text-xs">
                <thead className="bg-paper-100">
                  <tr>
                    <th rowSpan={specHeaderRows} className={`${headCell} w-9`}>
                      TT
                    </th>
                    <th rowSpan={specHeaderRows} className={`${headCell} min-w-36`}>
                      {profile.labels.topic}
                    </th>
                    <th rowSpan={specHeaderRows} className={`${headCell} min-w-40`}>
                      {profile.labels.content}
                    </th>
                    <th rowSpan={specHeaderRows} className={`${headCell} min-w-64`}>
                      {profile.labels.requirement}
                    </th>
                    {types.length > 0 && (
                      <th colSpan={types.length * 3} className={headCell}>
                        {profile.labels.allocation}
                      </th>
                    )}
                  </tr>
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
                          {getMatrixColumnLabel("essay", matrix.standard)}
                        </th>
                      )}
                    </tr>
                  )}
                  {hasObjective && (
                    <tr>
                      {objectiveTypes.map((type) => (
                        <th key={type} colSpan={3} className={headCell}>
                          {getMatrixColumnLabel(type, matrix.standard)}
                        </th>
                      ))}
                    </tr>
                  )}
                  {types.length > 0 && (
                    <tr className="bg-paper-50">
                      {types.flatMap((type) =>
                        COGNITIVE_LEVELS.map((level) => (
                          <th
                            key={`spec-h-${type}-${level}`}
                            className={`${headCell} font-semibold`}
                          >
                            {labels[level].short}
                          </th>
                        ))
                      )}
                    </tr>
                  )}
                </thead>

                <tbody>
                  {matrix.topics.map((row, index) => {
                    const levels = COGNITIVE_LEVELS.filter((level) =>
                      types.some(
                        (type) =>
                          getTopicTypeLevelStats(row, type, matrix).levels[level]
                            .count > 0
                      )
                    );
                    return (
                      <tr key={row.id}>
                        <td className={`${cell} text-center align-middle`}>
                          {index + 1}
                        </td>
                        <td className={cell}>
                          <p className="font-semibold">
                            {row.topic || "Chưa đặt tên chủ đề"}
                          </p>
                        </td>
                        <td className={cell}>
                          <p className="whitespace-pre-wrap">
                            {row.content || "Chưa nhập đơn vị kiến thức"}
                          </p>
                        </td>
                        <td className={cell}>
                          {(levels.length ? levels : COGNITIVE_LEVELS).map(
                            (level) => (
                              <label
                                key={level}
                                className="mb-3 block text-xs text-slate-600"
                              >
                                <span className="font-semibold text-slate-800">
                                  {labels[level].full}:
                                </span>
                                <textarea
                                  {...matrixFieldProps(
                                    issues,
                                    matrixFields.requirement(index, level)
                                  )}
                                  rows={3}
                                  value={row.requirements[level]}
                                  placeholder="Nhập hoặc dán yêu cầu cần đạt"
                                  onChange={(e) =>
                                    changeRow(index, {
                                      requirements: {
                                        ...row.requirements,
                                        [level]: e.target.value,
                                      },
                                    })
                                  }
                                  className={`${inputClass} block resize-y`}
                                />
                                <MatrixFieldError
                                  issues={issues}
                                  fieldId={matrixFields.requirement(index, level)}
                                />
                              </label>
                            )
                          )}
                          {row.requirement && (
                            <details className="text-xs text-slate-500">
                              <summary>Mô tả đã lưu trước đây</summary>
                              <p className="mt-2 whitespace-pre-wrap">
                                {row.requirement}
                              </p>
                            </details>
                          )}
                          {profile.sections.competency && (
                            <label className="mt-2 block text-xs text-slate-500">
                              Năng lực / mã năng lực (nếu dùng)
                              <input
                                value={row.competencyCodes ?? ""}
                                onChange={(e) =>
                                  changeRow(index, {
                                    competencyCodes: e.target.value,
                                  })
                                }
                                className={inputClass}
                              />
                            </label>
                          )}
                        </td>
                        {types.flatMap((type) =>
                          COGNITIVE_LEVELS.map((level) => {
                            const count = getTopicTypeLevelStats(row, type, matrix)
                              .levels[level].count;
                            return (
                              <td
                                key={`spec-cell-${row.id}-${type}-${level}`}
                                className={`${cell} text-center align-middle`}
                              >
                                {count > 0 ? count : "—"}
                              </td>
                            );
                          })
                        )}
                      </tr>
                    );
                  })}
                </tbody>

                {types.length > 0 && (
                  <tfoot className="bg-paper-50 text-center font-bold">
                    <tr>
                      <td colSpan={4} className={`${cell} text-left align-middle`}>
                        Tổng số câu
                      </td>
                      {types.flatMap((type) =>
                        COGNITIVE_LEVELS.map((level) => (
                          <td
                            key={`spec-sum-cnt-${type}-${level}`}
                            className={`${cell} align-middle`}
                          >
                            {summary.byTypeAndLevel[type][level].count}
                          </td>
                        ))
                      )}
                    </tr>
                    <tr>
                      <td colSpan={4} className={`${cell} text-left align-middle`}>
                        Tổng số điểm
                      </td>
                      {types.map((type) => (
                        <td
                          key={`spec-sum-pts-${type}`}
                          colSpan={3}
                          className={`${cell} align-middle`}
                        >
                          {formatScoreVi(summary.byType[type].points)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td colSpan={4} className={`${cell} text-left align-middle`}>
                        Tỉ lệ %
                      </td>
                      {types.map((type) => (
                        <td
                          key={`spec-sum-pct-${type}`}
                          colSpan={3}
                          className={`${cell} align-middle`}
                        >
                          {summary.byType[type].percent}%
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </section>
        )}

        {!profile.sections.specification && (
          <p className="text-xs text-slate-500">
            Bản đặc tả đang ẩn theo biểu mẫu. Nội dung vẫn được lưu; bật lại trong “Sửa biểu mẫu” để chỉnh.
          </p>
        )}

        {profile.sections.guidance && (
          <details id="document-guidance" className="text-sm text-slate-600">
            <summary className="cursor-pointer font-semibold">
              Căn cứ / hướng dẫn áp dụng
            </summary>
            <textarea
              {...matrixFieldProps(issues, matrixFields.guidance)}
              aria-label="Căn cứ áp dụng"
              rows={4}
              value={matrix.guidanceReference}
              onChange={(e) =>
                change({
                  ...draft,
                  matrix: { ...matrix, guidanceReference: e.target.value },
                })
              }
              className={`${inputClass} mt-2`}
            />
            <MatrixFieldError issues={issues} fieldId={matrixFields.guidance} />
          </details>
        )}

        {profile.sections.signatures && (
          <div className="grid grid-cols-1 gap-6 border-t border-paper-300 pt-5 text-center text-sm sm:grid-cols-3">
            {profile.signatureLabels.map((label, index) => (
              <div key={index}>
                <p className="font-bold">{label}</p>
                <p className="mt-1 italic">(Ký, ghi rõ họ tên)</p>
                <p className="mt-8 font-semibold">
                  {index === 2 ? teacherName : "\u00a0"}
                </p>
              </div>
            ))}
          </div>
        )}
      </article>

      <details className="desk-fold">
        <summary>Chi tiết câu và điểm thành phần (Đúng/Sai, tự luận)</summary>
        <div className="mt-3">
          <MatrixQuestionDetails
            config={matrix}
            issues={issues}
            onChange={(next) => change({ ...draft, matrix: next })}
          />
        </div>
      </details>

      <button
        type="button"
        onClick={onAdvanced}
        className="min-h-11 text-left text-xs font-semibold text-chalk-700 hover:underline"
      >
        Cấu hình chuyên môn: dạng câu, điểm mặc định, tỷ lệ mục tiêu →
      </button>

      <details id="document-review" className="desk-fold text-xs">
        <summary>Rà soát trước khi xuất bản đã kiểm tra</summary>
        {types.includes("true_false_4") && (
          <label className="mt-4 block">
            Cách chấm Đúng/Sai — theo hướng dẫn áp dụng
            <select
              {...matrixFieldProps(issues, matrixFields.trueFalseScoring)}
              value={matrix.trueFalseScoring}
              onChange={(e) =>
                change({
                  ...draft,
                  matrix: {
                    ...matrix,
                    trueFalseScoring: e.target.value as TrueFalseScoring,
                  },
                })
              }
              className={`${inputClass} mt-1`}
            >
              {Object.entries(TRUE_FALSE_SCORING_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <MatrixFieldError
              issues={issues}
              fieldId={matrixFields.trueFalseScoring}
            />
          </label>
        )}
        {matrix.starterTemplate && (
          <div
            {...matrixFieldProps(issues, matrixFields.templateReview)}
            tabIndex={-1}
            className="mt-4"
          >
            <p>
              Nguồn: {matrix.starterTemplate.name}. Nội dung minh họa/bản sao cần rà soát.
            </p>
            <label className="mt-2 flex items-start gap-2">
              <input
                type="checkbox"
                checked={matrix.starterTemplate.contentReviewed}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    matrix: {
                      ...matrix,
                      reviewStatus: "draft",
                      starterTemplate: {
                        ...matrix.starterTemplate!,
                        contentReviewed: e.target.checked,
                      },
                    },
                  })
                }
              />
              <span>
                Tôi đã đối chiếu nội dung, yêu cầu cần đạt, phân bổ và hướng dẫn tại đơn vị.
              </span>
            </label>
            <MatrixFieldError
              issues={issues}
              fieldId={matrixFields.templateReview}
            />
          </div>
        )}
        <ul className="mt-4 space-y-2 leading-5">
          {getAssessmentNotes(
            matrix.standard,
            draft.grade,
            matrix.assessmentPeriod
          ).map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        <div className="mt-3 flex flex-col gap-2">
          {ASSESSMENT_SOURCES.map((source) => (
            <a
              key={source.url}
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-chalk-700 underline"
            >
              {source.label} ↗
            </a>
          ))}
        </div>
        <p className="mt-4">
          Đây là khung tham khảo, không tự sinh nội dung hay chứng nhận chuyên môn. Bản nháp luôn lưu/xuất được; ẩn mục không làm hồ sơ tự đủ điều kiện.
        </p>
      </details>
    </div>
  );
}
