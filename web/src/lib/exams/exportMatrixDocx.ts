import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from "docx";
import {
  COGNITIVE_LEVELS,
  QUESTION_TYPE_LABELS,
  calculateMatrixSummary,
  formatScoreVi,
  getActiveQuestionTypes,
  getCognitiveLabels,
  getCognitiveDescriptions,
  getMatrixColumnLabel,
  getObjectiveQuestionTypes,
  getQuestionPartLabel,
  getQuestionItemLabel,
  getQuestionPlans,
  getTopicLevelSummary,
  getTopicTypeLevelStats,
  ASSESSMENT_PERIOD_LABELS,
  TRUE_FALSE_SCORING_LABELS,
  type ExamMatrixConfig,
} from "@/lib/exams/matrix";
import { validateMatrix } from "@/lib/exams/matrixValidation";
import { normalizeDocumentProfile } from "@/lib/exams/documentProfile";

export interface MatrixExportMeta {
  title: string;
  subject: string;
  grade: string;
  schoolName?: string;
  teacherName?: string;
  durationMinutes: number;
  isPro: boolean;
  draft?: boolean;
}

const FONT_NAME = "Times New Roman";

const CELL_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
  left: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
  right: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
};

function makeCell(
  text: string,
  options?: {
    bold?: boolean;
    italics?: boolean;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    colSpan?: number;
    rowSpan?: number;
    shading?: string;
    sizeHalfPt?: number;
    widthPct?: number;
  }
): TableCell {
  return new TableCell({
    columnSpan: options?.colSpan,
    rowSpan: options?.rowSpan,
    verticalAlign: VerticalAlign.CENTER,
    borders: CELL_BORDERS,
    width: options?.widthPct
      ? { size: options.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    shading: options?.shading
      ? { type: ShadingType.CLEAR, fill: options.shading }
      : undefined,
    margins: {
      top: 50,
      bottom: 50,
      left: 55,
      right: 55,
    },
    children: text.split("\n").map(
      (line) =>
        new Paragraph({
          alignment: options?.align ?? AlignmentType.CENTER,
          children: [
            new TextRun({
              text: line,
              font: FONT_NAME,
              size: options?.sizeHalfPt ?? 19,
              bold: options?.bold ?? false,
              italics: options?.italics ?? false,
            }),
          ],
        })
    ),
  });
}

function makeRichCell(
  paragraphs: Paragraph[],
  options?: {
    colSpan?: number;
    rowSpan?: number;
    shading?: string;
    widthPct?: number;
  }
): TableCell {
  return new TableCell({
    columnSpan: options?.colSpan,
    rowSpan: options?.rowSpan,
    verticalAlign: VerticalAlign.TOP,
    borders: CELL_BORDERS,
    width: options?.widthPct
      ? { size: options.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    shading: options?.shading
      ? { type: ShadingType.CLEAR, fill: options.shading }
      : undefined,
    margins: {
      top: 50,
      bottom: 50,
      left: 65,
      right: 65,
    },
    children: paragraphs.length > 0 ? paragraphs : [new Paragraph("")],
  });
}

export async function buildMatrixDocxBlob(
  config: ExamMatrixConfig,
  meta: MatrixExportMeta
): Promise<Blob> {
  const validation = validateMatrix(config, meta);
  if (!meta.draft && !validation.canFinalize) {
    throw new Error(validation.errors.join(" "));
  }
  const summary = calculateMatrixSummary(config);
  const profile = normalizeDocumentProfile(config.documentProfile, config.standard);
  const activeTypes = getActiveQuestionTypes(config);
  const objectiveTypes = getObjectiveQuestionTypes(activeTypes);
  const hasObjective = objectiveTypes.length > 0;
  const hasEssay = activeTypes.includes("essay");
  const levelLabels = getCognitiveLabels(config.standard);
  const standardName =
    config.standard === "tt27"
      ? "Thông tư 27 (Tiểu học)"
      : "Công văn 7991 (THCS / THPT)";

  // ===== BẢNG I: KHUNG MA TRẬN (THEO PHỤ LỤC 1 CV 7991 / TT 27) =====
  const matrixHeaderRowCount =
    activeTypes.length === 0 ? 2 : hasObjective ? 4 : 3;
  const matrixNumericCols = activeTypes.length * 3 + 3;
  const matrixNumColPct = 58 / Math.max(1, matrixNumericCols);
  const matrixHeaderRows: TableRow[] = [];

  // Hàng tiêu đề 1: TT | Chủ đề/Chương | Nội dung/đơn vị kiến thức | Mức độ đánh giá | Tổng | Tỉ lệ % điểm
  matrixHeaderRows.push(
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        makeCell("TT", {
          bold: true,
          rowSpan: matrixHeaderRowCount,
          shading: "E2E8F0",
          widthPct: 3,
          sizeHalfPt: 18,
        }),
        makeCell(profile.labels.topic, {
          bold: true,
          rowSpan: matrixHeaderRowCount,
          shading: "E2E8F0",
          widthPct: 14,
          sizeHalfPt: 18,
        }),
        makeCell(profile.labels.content, {
          bold: true,
          rowSpan: matrixHeaderRowCount,
          shading: "E2E8F0",
          widthPct: 19,
          sizeHalfPt: 18,
        }),
        ...(activeTypes.length > 0
          ? [
              makeCell("Mức độ đánh giá", {
                bold: true,
                colSpan: activeTypes.length * 3,
                shading: "E2E8F0",
                widthPct: matrixNumColPct * activeTypes.length * 3,
                sizeHalfPt: 18,
              }),
            ]
          : []),
        makeCell("Tổng", {
          bold: true,
          colSpan: 3,
          rowSpan: matrixHeaderRowCount - 1,
          shading: "E2E8F0",
          widthPct: matrixNumColPct * 3,
          sizeHalfPt: 18,
        }),
        makeCell("Tỉ lệ %\nđiểm", {
          bold: true,
          rowSpan: matrixHeaderRowCount,
          shading: "E2E8F0",
          widthPct: 6,
          sizeHalfPt: 18,
        }),
      ],
    })
  );

  // Hàng tiêu đề 2: TNKQ | Tự luận
  if (activeTypes.length > 0) {
    matrixHeaderRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          ...(hasObjective
            ? [
                makeCell("TNKQ", {
                  bold: true,
                  colSpan: objectiveTypes.length * 3,
                  shading: "E2E8F0",
                  widthPct: matrixNumColPct * objectiveTypes.length * 3,
                  sizeHalfPt: 18,
                }),
              ]
            : []),
          ...(hasEssay
            ? [
                makeCell(
                  `${getMatrixColumnLabel("essay", config.standard)}\n(${getQuestionItemLabel("essay")}; điểm riêng)`,
                  {
                    bold: true,
                    colSpan: 3,
                    rowSpan: hasObjective ? 2 : 1,
                    shading: "E2E8F0",
                    widthPct: matrixNumColPct * 3,
                    sizeHalfPt: 17,
                  }
                ),
              ]
            : []),
        ],
      })
    );
  }

  // Hàng tiêu đề 3: Nhiều lựa chọn | “Đúng – Sai” | Trả lời ngắn (khi có TNKQ)
  if (hasObjective) {
    matrixHeaderRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: objectiveTypes.map((qType) =>
          makeCell(
            `${getMatrixColumnLabel(qType, config.standard)}\n${
              qType === "true_false_4"
                ? "(4 nhận định/câu)"
                : `(${formatScoreVi(config.pointsPerQuestion[qType])}đ/câu)`
            }`,
            {
              bold: true,
              colSpan: 3,
              shading: "EDF2F7",
              widthPct: matrixNumColPct * 3,
              sizeHalfPt: 17,
            }
          )
        ),
      })
    );
  }

  // Hàng tiêu đề cuối: Biết | Hiểu | Vận dụng (hoặc Mức 1 | Mức 2 | Mức 3)
  matrixHeaderRows.push(
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        ...activeTypes.flatMap(() =>
          COGNITIVE_LEVELS.map((level) =>
            makeCell(levelLabels[level].short, {
              bold: true,
              shading: "F1F5F9",
              widthPct: matrixNumColPct,
              sizeHalfPt: 16,
            })
          )
        ),
        ...COGNITIVE_LEVELS.map((level) =>
          makeCell(levelLabels[level].short, {
            bold: true,
            shading: "E2E8F0",
            widthPct: matrixNumColPct,
            sizeHalfPt: 16,
          })
        ),
      ],
    })
  );

  // Các hàng chủ đề / đơn vị kiến thức
  const topicRows = config.topics.map((row, idx) => {
    const rowSummary = getTopicLevelSummary(row, config, summary.totalPoints);
    return new TableRow({
      cantSplit: true,
      children: [
        makeCell(String(idx + 1), { widthPct: 3, sizeHalfPt: 18 }),
        makeCell(row.topic || `Chủ đề ${idx + 1}`, {
          align: AlignmentType.LEFT,
          bold: true,
          widthPct: 14,
          sizeHalfPt: 18,
        }),
        makeCell(row.content || "(Chưa nhập đơn vị nội dung)", {
          align: AlignmentType.LEFT,
          widthPct: 19,
          sizeHalfPt: 18,
        }),
        ...activeTypes.flatMap((qType) =>
          COGNITIVE_LEVELS.map((level) => {
            const count = getTopicTypeLevelStats(row, qType, config).levels[level]
              .count;
            return makeCell(count > 0 ? String(count) : "", {
              widthPct: matrixNumColPct,
              sizeHalfPt: 18,
            });
          })
        ),
        ...COGNITIVE_LEVELS.map((level) =>
          makeCell(
            rowSummary.levels[level].count > 0
              ? String(rowSummary.levels[level].count)
              : "0",
            {
              bold: true,
              shading: "F8FAFC",
              widthPct: matrixNumColPct,
              sizeHalfPt: 18,
            }
          )
        ),
        makeCell(`${rowSummary.percent}%`, {
          bold: true,
          widthPct: 6,
          sizeHalfPt: 18,
        }),
      ],
    });
  });

  // 3 hàng tổng kết chuẩn Phụ lục 1: Tổng số câu / Tổng số điểm / Tỉ lệ %
  const totalQuestionsRow = new TableRow({
    cantSplit: true,
    children: [
      makeCell("Tổng số câu", {
        bold: true,
        colSpan: 3,
        shading: "F8FAFC",
        sizeHalfPt: 18,
      }),
      ...activeTypes.flatMap((qType) =>
        COGNITIVE_LEVELS.map((level) => {
          const sum = summary.byTypeAndLevel[qType][level].count;
          return makeCell(sum > 0 ? String(sum) : "0", {
            bold: true,
            shading: "F8FAFC",
            sizeHalfPt: 18,
          });
        })
      ),
      ...COGNITIVE_LEVELS.map((level) =>
        makeCell(String(summary.byLevel[level].count), {
          bold: true,
          shading: "EDF2F7",
          sizeHalfPt: 18,
        })
      ),
      makeCell(`${summary.totalQuestions} câu`, {
        bold: true,
        shading: "E0E7FF",
        sizeHalfPt: 18,
      }),
    ],
  });

  const totalPointsRow = new TableRow({
    cantSplit: true,
    children: [
      makeCell("Tổng số điểm", {
        bold: true,
        colSpan: 3,
        shading: "F8FAFC",
        sizeHalfPt: 18,
      }),
      ...activeTypes.map((qType) =>
        makeCell(formatScoreVi(summary.byType[qType].points), {
          bold: true,
          colSpan: 3,
          shading: "F8FAFC",
          sizeHalfPt: 18,
        })
      ),
      ...COGNITIVE_LEVELS.map((level) =>
        makeCell(formatScoreVi(summary.byLevel[level].points), {
          bold: true,
          shading: "EDF2F7",
          sizeHalfPt: 18,
        })
      ),
      makeCell(formatScoreVi(summary.totalPoints), {
        bold: true,
        shading: "E0E7FF",
        sizeHalfPt: 18,
      }),
    ],
  });

  const totalPercentRow = new TableRow({
    cantSplit: true,
    children: [
      makeCell("Tỉ lệ %", {
        bold: true,
        colSpan: 3,
        shading: "F8FAFC",
        sizeHalfPt: 18,
      }),
      ...activeTypes.map((qType) =>
        makeCell(`${summary.byType[qType].percent}%`, {
          bold: true,
          colSpan: 3,
          shading: "F8FAFC",
          sizeHalfPt: 18,
        })
      ),
      ...COGNITIVE_LEVELS.map((level) =>
        makeCell(`${summary.byLevel[level].percent}%`, {
          bold: true,
          shading: "EDF2F7",
          sizeHalfPt: 18,
        })
      ),
      makeCell(summary.totalPoints > 0 ? "100%" : "0%", {
        bold: true,
        shading: "E0E7FF",
        sizeHalfPt: 18,
      }),
    ],
  });

  const matrixTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      ...matrixHeaderRows,
      ...topicRows,
      totalQuestionsRow,
      totalPointsRow,
      totalPercentRow,
    ],
  });

  // ===== BẢNG II: BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ (THEO PHỤ LỤC 2 CV 7991 / TT 27) =====
  const specHeaderRowCount =
    activeTypes.length === 0 ? 1 : hasObjective ? 4 : 3;
  const specGridPct = activeTypes.length > 0 ? 36 : 0;
  const specReqPct = activeTypes.length > 0 ? 34 : 70;
  const specNumColPct =
    activeTypes.length > 0 ? specGridPct / (activeTypes.length * 3) : 0;

  const specHeaderRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        makeCell("TT", {
          bold: true,
          rowSpan: specHeaderRowCount,
          shading: "E2E8F0",
          widthPct: 3,
          sizeHalfPt: 18,
        }),
        makeCell(profile.labels.topic, {
          bold: true,
          rowSpan: specHeaderRowCount,
          shading: "E2E8F0",
          widthPct: 12,
          sizeHalfPt: 18,
        }),
        makeCell(profile.labels.content, {
          bold: true,
          rowSpan: specHeaderRowCount,
          shading: "E2E8F0",
          widthPct: 15,
          sizeHalfPt: 18,
        }),
        makeCell(profile.labels.requirement, {
          bold: true,
          rowSpan: specHeaderRowCount,
          shading: "E2E8F0",
          widthPct: specReqPct,
          sizeHalfPt: 18,
        }),
        ...(activeTypes.length > 0
          ? [
              makeCell(profile.labels.allocation, {
                bold: true,
                colSpan: activeTypes.length * 3,
                shading: "E2E8F0",
                widthPct: specGridPct,
                sizeHalfPt: 18,
              }),
            ]
          : []),
      ],
    }),
  ];

  if (activeTypes.length > 0) {
    specHeaderRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          ...(hasObjective
            ? [
                makeCell("TNKQ", {
                  bold: true,
                  colSpan: objectiveTypes.length * 3,
                  shading: "E2E8F0",
                  widthPct: specNumColPct * objectiveTypes.length * 3,
                  sizeHalfPt: 18,
                }),
              ]
            : []),
          ...(hasEssay
            ? [
                makeCell(getMatrixColumnLabel("essay", config.standard), {
                  bold: true,
                  colSpan: 3,
                  rowSpan: hasObjective ? 2 : 1,
                  shading: "E2E8F0",
                  widthPct: specNumColPct * 3,
                  sizeHalfPt: 17,
                }),
              ]
            : []),
        ],
      })
    );
  }

  if (hasObjective) {
    specHeaderRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: objectiveTypes.map((qType) =>
          makeCell(getMatrixColumnLabel(qType, config.standard), {
            bold: true,
            colSpan: 3,
            shading: "EDF2F7",
            widthPct: specNumColPct * 3,
            sizeHalfPt: 17,
          })
        ),
      })
    );
  }

  if (activeTypes.length > 0) {
    specHeaderRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: activeTypes.flatMap(() =>
          COGNITIVE_LEVELS.map((level) =>
            makeCell(levelLabels[level].short, {
              bold: true,
              shading: "F1F5F9",
              widthPct: specNumColPct,
              sizeHalfPt: 16,
            })
          )
        ),
      })
    );
  }

  const specRows = config.topics.map((row, idx) => {
    const allocated = COGNITIVE_LEVELS.filter((level) =>
      activeTypes.some(
        (type) => getTopicTypeLevelStats(row, type, config).levels[level].count > 0
      )
    );
    // Khung trống cũng hiển thị đủ các mức để thầy cô điền tiếp trong Word.
    const visibleLevels = allocated.length ? allocated : COGNITIVE_LEVELS;
    const reqParagraphs: Paragraph[] = visibleLevels.flatMap((level) => {
      const text =
        row.requirements[level]?.trim() ||
        "(Chưa nhập yêu cầu cần đạt theo mức độ)";
      const lines = text.split("\n");
      return lines.map(
        (line, lineIdx) =>
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { after: lineIdx === lines.length - 1 ? 60 : 20 },
            children:
              lineIdx === 0
                ? [
                    new TextRun({
                      text: `${levelLabels[level].full}: `,
                      font: FONT_NAME,
                      size: 18,
                      bold: true,
                    }),
                    new TextRun({
                      text: line,
                      font: FONT_NAME,
                      size: 18,
                    }),
                  ]
                : [
                    new TextRun({
                      text: line,
                      font: FONT_NAME,
                      size: 18,
                    }),
                  ],
          })
      );
    });

    if (profile.sections.competency && row.competencyCodes?.trim()) {
      reqParagraphs.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 40 },
          children: [
            new TextRun({
              text: `Năng lực: ${row.competencyCodes.trim()}`,
              font: FONT_NAME,
              size: 18,
              italics: true,
            }),
          ],
        })
      );
    }

    return new TableRow({
      cantSplit: true,
      children: [
        makeCell(String(idx + 1), { widthPct: 3, sizeHalfPt: 18 }),
        makeCell(row.topic || `Chủ đề ${idx + 1}`, {
          align: AlignmentType.LEFT,
          bold: true,
          widthPct: 12,
          sizeHalfPt: 18,
        }),
        makeCell(row.content || "(Chưa nhập đơn vị nội dung)", {
          align: AlignmentType.LEFT,
          widthPct: 15,
          sizeHalfPt: 18,
        }),
        makeRichCell(reqParagraphs, { widthPct: specReqPct }),
        ...activeTypes.flatMap((qType) =>
          COGNITIVE_LEVELS.map((level) => {
            const count = getTopicTypeLevelStats(row, qType, config).levels[level]
              .count;
            return makeCell(count > 0 ? String(count) : "", {
              widthPct: specNumColPct,
              sizeHalfPt: 18,
            });
          })
        ),
      ],
    });
  });

  const specFooterRows: TableRow[] =
    activeTypes.length > 0
      ? [
          new TableRow({
            cantSplit: true,
            children: [
              makeCell("Tổng số câu", {
                bold: true,
                colSpan: 4,
                shading: "F8FAFC",
                sizeHalfPt: 18,
              }),
              ...activeTypes.flatMap((qType) =>
                COGNITIVE_LEVELS.map((level) => {
                  const sum = summary.byTypeAndLevel[qType][level].count;
                  return makeCell(sum > 0 ? String(sum) : "0", {
                    bold: true,
                    shading: "F8FAFC",
                    sizeHalfPt: 18,
                  });
                })
              ),
            ],
          }),
          new TableRow({
            cantSplit: true,
            children: [
              makeCell("Tổng số điểm", {
                bold: true,
                colSpan: 4,
                shading: "F8FAFC",
                sizeHalfPt: 18,
              }),
              ...activeTypes.map((qType) =>
                makeCell(formatScoreVi(summary.byType[qType].points), {
                  bold: true,
                  colSpan: 3,
                  shading: "F8FAFC",
                  sizeHalfPt: 18,
                })
              ),
            ],
          }),
          new TableRow({
            cantSplit: true,
            children: [
              makeCell("Tỉ lệ %", {
                bold: true,
                colSpan: 4,
                shading: "F8FAFC",
                sizeHalfPt: 18,
              }),
              ...activeTypes.map((qType) =>
                makeCell(`${summary.byType[qType].percent}%`, {
                  bold: true,
                  colSpan: 3,
                  shading: "F8FAFC",
                  sizeHalfPt: 18,
                })
              ),
            ],
          }),
        ]
      : [];

  const specTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [...specHeaderRows, ...specRows, ...specFooterRows],
  });

  // ===== BẢNG III: PHÂN BỔ CÂU HỎI VÀ ĐIỂM THÀNH PHẦN DỰ KIẾN =====
  const questionDetailRows = config.topics.flatMap((row) =>
    activeTypes.flatMap((type) => {
      if (type !== "essay" && type !== "true_false_4") return [];
      return getQuestionPlans(row, type, config).map(
        (plan, index) =>
          new TableRow({
            cantSplit: true,
            children: [
              makeCell(
                `${row.topic}\n${row.content}\n${QUESTION_TYPE_LABELS[type].short} — câu ${index + 1}`,
                { align: AlignmentType.LEFT }
              ),
              makeCell(`${formatScoreVi(plan.points)} điểm`),
              makeCell(
                plan.parts.length > 0
                  ? plan.parts
                      .map(
                        (part) =>
                          `${getQuestionPartLabel(type)} ${part.label}: ${levelLabels[part.level].full}${
                            type === "essay" || config.trueFalseScoring === "per_statement"
                              ? ` — ${formatScoreVi(part.points)} điểm`
                              : ""
                          }`
                      )
                      .join("\n")
                  : levelLabels[plan.level].full,
                { align: AlignmentType.LEFT }
              ),
            ],
          })
      );
    })
  );

  const detailTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell("Nội dung / Câu", { bold: true, shading: "E2E8F0" }),
          makeCell("Điểm câu", { bold: true, shading: "E2E8F0" }),
          makeCell("Mức độ nhận thức / Biểu điểm thành phần", {
            bold: true,
            shading: "E2E8F0",
          }),
        ],
      }),
      ...questionDetailRows,
    ],
  });

  const noBorders = {
    top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  };

  function makeSignatureCell(
    lines: {
      text: string;
      bold?: boolean;
      italics?: boolean;
      spaceBefore?: number;
    }[]
  ) {
    return new TableCell({
      borders: noBorders,
      width: { size: 33.33, type: WidthType.PERCENTAGE },
      margins: { top: 60, bottom: 20, left: 40, right: 40 },
      children: lines.map(
        (line, idx) =>
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepLines: true,
            keepNext: idx < lines.length - 1,
            spacing: {
              before: line.spaceBefore ?? 0,
              after: 30,
            },
            children: [
              new TextRun({
                text: line.text,
                font: FONT_NAME,
                size: 21,
                bold: line.bold ?? false,
                italics: line.italics ?? false,
              }),
            ],
          })
      ),
    });
  }

  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeSignatureCell([
            { text: " ", spaceBefore: 0 },
            { text: profile.signatureLabels[0], bold: true },
            { text: "(Ký, ghi rõ họ tên)", italics: true },
            { text: " ", spaceBefore: 480 },
          ]),
          makeSignatureCell([
            { text: " ", spaceBefore: 0 },
            { text: profile.signatureLabels[1], bold: true },
            { text: "(Ký, ghi rõ họ tên)", italics: true },
            { text: " ", spaceBefore: 480 },
          ]),
          makeSignatureCell([
            { text: "Ngày ..... tháng ..... năm 20.....", italics: true },
            { text: profile.signatureLabels[2], bold: true },
            { text: "(Ký, ghi rõ họ tên)", italics: true },
            {
              text: meta.teacherName?.trim() || " ",
              bold: true,
              spaceBefore: 480,
            },
          ]),
        ],
      }),
    ],
  });

  const periodSubtitle = config.assessmentPeriod
    ? `  —  Thời điểm: ${ASSESSMENT_PERIOD_LABELS[config.assessmentPeriod]}`
    : "";

  const regulationFootnotes: Paragraph[] =
    config.standard === "cv7991"
      ? [
          new Paragraph({
            spacing: { before: 80, after: 40 },
            children: [
              new TextRun({
                text: "Chú thích (theo Phụ lục 1 Công văn 7991/BGDĐT-GDTrH): ",
                font: FONT_NAME,
                size: 19,
                bold: true,
                italics: true,
              }),
              new TextRun({
                text: "Dạng “Đúng – Sai” mỗi câu gồm 4 ý (nhận định), học sinh chọn đúng hoặc sai cho từng ý. Đối với môn học không sử dụng dạng câu hỏi Trả lời ngắn thì chuyển toàn bộ số điểm của dạng này sang dạng “Đúng – Sai”. Tỉ lệ điểm tham khảo: Nhiều lựa chọn (~30%), “Đúng – Sai” (~20%), Trả lời ngắn (~20%), Tự luận (~30%); tổng mức độ tham khảo: Biết (~40%), Hiểu (~30%), Vận dụng (~30%).",
                font: FONT_NAME,
                size: 19,
                italics: true,
              }),
            ],
          }),
        ]
      : [
          new Paragraph({
            spacing: { before: 80, after: 40 },
            children: [
              new TextRun({
                text: "Lưu ý (theo Điều 7 Thông tư 27/2020/TT-BGDĐT): ",
                font: FONT_NAME,
                size: 19,
                bold: true,
                italics: true,
              }),
              new TextRun({
                text: "Bài kiểm tra định kì Tiểu học được sửa lỗi, nhận xét, cho điểm theo thang điểm 10, không cho điểm thập phân trên tổng điểm bài kiểm tra. Cơ cấu mức độ (Mức 1, Mức 2, Mức 3) áp dụng theo kế hoạch chuyên môn của nhà trường và hướng dẫn của Sở GD&ĐT.",
                font: FONT_NAME,
                size: 19,
                italics: true,
              }),
            ],
          }),
        ];

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              // docx tự đảo chiều rộng/cao khi orientation=landscape.
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
              orientation:
                profile.orientation === "landscape"
                  ? PageOrientation.LANDSCAPE
                  : PageOrientation.PORTRAIT,
            },
            margin: {
              top: convertMillimetersToTwip(18),
              bottom: convertMillimetersToTwip(18),
              left: convertMillimetersToTwip(20),
              right: convertMillimetersToTwip(15),
            },
          },
        },
        footers: meta.isPro
          ? undefined
          : {
              default: new Footer({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: "Tạo bởi LopHocSo.vn (Bản dùng thử)",
                        font: FONT_NAME,
                        size: 18,
                        italics: true,
                        color: "64748B",
                      }),
                    ],
                  }),
                ],
              }),
            },
        children: [
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: meta.draft
                  ? "BẢN NHÁP — CHƯA HOÀN THIỆN CẤU HÌNH"
                  : "ĐÃ KIỂM TRA CẤU HÌNH — CẦN DUYỆT CHUYÊN MÔN",
                font: FONT_NAME,
                size: 22,
                bold: true,
                color: meta.draft ? "B45309" : "166534",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: (
                  meta.schoolName?.trim() || "TRƯỜNG ........................."
                ).toUpperCase(),
                font: FONT_NAME,
                size: 24,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `${profile.labels.documentTitle}: ${meta.title.toUpperCase()}`,
                font: FONT_NAME,
                size: 26,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: `Môn: ${meta.subject || "..."}  —  Khối: ${meta.grade || "..."}${periodSubtitle}  —  Thời gian: ${meta.durationMinutes} phút  —  Chế độ: ${standardName}`,
                font: FONT_NAME,
                size: 22,
                italics: true,
              }),
            ],
          }),
          new Paragraph({
            keepNext: true,
            spacing: { after: 100 },
            children: [
              new TextRun({
                text: profile.labels.matrixTitle,
                font: FONT_NAME,
                size: 24,
                bold: true,
              }),
            ],
          }),
          matrixTable,
          ...COGNITIVE_LEVELS.map(
            (level) =>
              new Paragraph({
                spacing: { before: level === "nhan_biet" ? 80 : 20 },
                children: [
                  new TextRun({
                    text: `${levelLabels[level].full}: ${getCognitiveDescriptions(config.standard)[level]}`,
                    font: FONT_NAME,
                    size: 19,
                  }),
                ],
              })
          ),
          new Paragraph({
            spacing: { before: 80, after: 80 },
            children: [
              new TextRun({
                text: `Tổng: ${summary.totalQuestions} câu độc lập / ${summary.totalItems} đơn vị đánh giá. Đơn vị đánh giá là câu không chia nhỏ, nhận định Đúng/Sai hoặc phần trả lời tự luận; không cộng các nhận định thành số câu độc lập.`,
                font: FONT_NAME,
                size: 19,
              }),
            ],
          }),
          ...regulationFootnotes,
          ...(profile.sections.guidance
            ? [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Thời điểm: ${ASSESSMENT_PERIOD_LABELS[config.assessmentPeriod]}. Căn cứ áp dụng: ${config.guidanceReference || "(Chưa ghi)"}. Mẫu của sản phẩm chỉ để tham khảo, không phải cấu trúc bắt buộc cho mọi môn/lớp.`,
                      font: FONT_NAME,
                      size: 19,
                    }),
                  ],
                }),
              ]
            : []),
          ...(config.starterTemplate
            ? [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Nguồn mẫu/bản sao: ${config.starterTemplate.name}. ${
                        config.starterTemplate.contentReviewed
                          ? "Giáo viên đã xác nhận rà soát nội dung trong phiên làm việc; không phải chứng nhận chuyên môn/pháp lý của phần mềm."
                          : "Chưa xác nhận rà soát nội dung; không dùng trực tiếp nội dung minh họa làm đề chính thức."
                      }`,
                      font: FONT_NAME,
                      size: 19,
                      italics: true,
                    }),
                  ],
                }),
              ]
            : []),
          ...(summary.byType.true_false_4.count > 0
            ? [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Cách chấm Đúng/Sai: ${TRUE_FALSE_SCORING_LABELS[config.trueFalseScoring]}.`,
                      font: FONT_NAME,
                      size: 19,
                    }),
                  ],
                }),
              ]
            : []),
          ...validation.warnings.map(
            (warning) =>
              new Paragraph({
                children: [
                  new TextRun({
                    text: warning,
                    font: FONT_NAME,
                    size: 19,
                    italics: true,
                  }),
                ],
              })
          ),
          ...(meta.draft
            ? validation.issues.flatMap((issue) => [
                new Paragraph({
                  keepNext: true,
                  children: [
                    new TextRun({
                      text: `Cần bổ sung: ${issue.message}`,
                      font: FONT_NAME,
                      size: 19,
                      color: "B45309",
                    }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Vị trí: ${issue.location}. ${issue.hint}`,
                      font: FONT_NAME,
                      size: 19,
                      color: "B45309",
                    }),
                  ],
                }),
              ])
            : []),
          new Paragraph({
            spacing: { before: 100, after: 180 },
            children: [
              new TextRun({
                text: `Tỷ lệ mức độ: ${COGNITIVE_LEVELS.map(
                  (level) =>
                    `${levelLabels[level].full}: ${summary.byLevel[level].percent}% (${formatScoreVi(summary.byLevel[level].points)} điểm)`
                ).join("  |  ")}`,
                font: FONT_NAME,
                size: 19,
                italics: true,
              }),
            ],
          }),
          ...(profile.sections.specification
            ? [
                new Paragraph({
                  keepNext: true,
                  spacing: { before: 140, after: 100 },
                  children: [
                    new TextRun({
                      text: profile.labels.specificationTitle,
                      font: FONT_NAME,
                      size: 24,
                      bold: true,
                    }),
                  ],
                }),
                specTable,
              ]
            : []),
          ...(profile.sections.questionDetails && questionDetailRows.length > 0
            ? [
                new Paragraph({
                  keepNext: true,
                  spacing: { before: 160, after: 100 },
                  children: [
                    new TextRun({
                      text: "III. PHÂN BỔ CÂU HỎI VÀ ĐIỂM THÀNH PHẦN DỰ KIẾN",
                      font: FONT_NAME,
                      size: 24,
                      bold: true,
                    }),
                  ],
                }),
                detailTable,
              ]
            : []),
          new Paragraph({
            keepNext: true,
            spacing: { before: 160, after: 40 },
            children: [],
          }),
          ...(profile.sections.signatures ? [signatureTable] : []),
        ],
      },
    ],
  });

  return await Packer.toBlob(doc);
}
