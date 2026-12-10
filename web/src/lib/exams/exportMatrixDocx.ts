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
  TableLayoutType,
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
  getMatrixColumnLabel,
  getObjectiveQuestionTypes,
  getQuestionPartLabel,
  getQuestionPlans,
  getTopicLevelSummary,
  getTopicTypeLevelStats,
  ASSESSMENT_PERIOD_LABELS,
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

const SINGLE_BORDER = { style: BorderStyle.SINGLE, size: 4, color: "334155" };

const CELL_BORDERS = {
  top: SINGLE_BORDER,
  bottom: SINGLE_BORDER,
  left: SINGLE_BORDER,
  right: SINGLE_BORDER,
};

const TABLE_BORDERS = {
  top: SINGLE_BORDER,
  bottom: SINGLE_BORDER,
  left: SINGLE_BORDER,
  right: SINGLE_BORDER,
  insideHorizontal: SINGLE_BORDER,
  insideVertical: SINGLE_BORDER,
};

/** Chia tổng độ rộng (twips) thành mảng số nguyên khớp tuyệt đối để Word không tràn lề phải. */
function allocateColumnWidths(totalTwips: number, weights: number[]): number[] {
  const sum = weights.reduce((acc, item) => acc + item, 0);
  if (sum <= 0 || weights.length === 0) return [];
  const widths = weights.map((weight) => Math.floor((totalTwips * weight) / sum));
  let remainder = totalTwips - widths.reduce((acc, item) => acc + item, 0);
  // Cộng phần dư làm tròn vào các cột chữ rộng nhất (chỉ vài twips)
  const widestIdx = widths.reduce(
    (best, val, idx) => (val > widths[best] ? idx : best),
    0
  );
  if (remainder !== 0) {
    widths[widestIdx] += remainder;
    remainder = 0;
  }
  return widths;
}

function spanWidth(widths: number[], start: number, span: number): number {
  let total = 0;
  for (let i = start; i < start + span && i < widths.length; i++) {
    total += widths[i];
  }
  return total;
}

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
    widthDxa?: number;
    compact?: boolean;
  }
): TableCell {
  const padX = options?.compact ? 25 : 55;
  return new TableCell({
    columnSpan: options?.colSpan,
    rowSpan: options?.rowSpan,
    verticalAlign: VerticalAlign.CENTER,
    borders: CELL_BORDERS,
    width: options?.widthDxa
      ? { size: options.widthDxa, type: WidthType.DXA }
      : undefined,
    shading: options?.shading
      ? { type: ShadingType.CLEAR, fill: options.shading }
      : undefined,
    margins: {
      top: 45,
      bottom: 45,
      left: padX,
      right: padX,
    },
    children: text.split("\n").map(
      (line) =>
        new Paragraph({
          alignment: options?.align ?? AlignmentType.CENTER,
          children: [
            new TextRun({
              text: line,
              font: FONT_NAME,
              size: options?.sizeHalfPt ?? 18,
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
    widthDxa?: number;
  }
): TableCell {
  return new TableCell({
    columnSpan: options?.colSpan,
    rowSpan: options?.rowSpan,
    verticalAlign: VerticalAlign.TOP,
    borders: CELL_BORDERS,
    width: options?.widthDxa
      ? { size: options.widthDxa, type: WidthType.DXA }
      : undefined,
    shading: options?.shading
      ? { type: ShadingType.CLEAR, fill: options.shading }
      : undefined,
    margins: {
      top: 45,
      bottom: 45,
      left: 60,
      right: 60,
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

  // Kích thước lề & vùng in chính xác theo đơn vị twips (DXA) để tuyệt đối không tràn/cắt viền phải
  const isLandscape = profile.orientation === "landscape";
  const marginTopMm = isLandscape ? 16 : 18;
  const marginBottomMm = isLandscape ? 16 : 18;
  const marginLeftMm = isLandscape ? 15 : 18;
  const marginRightMm = 15;
  const pageWidthMm = isLandscape ? 297 : 210;
  const usableWidthTwips = Math.floor(
    convertMillimetersToTwip(pageWidthMm - marginLeftMm - marginRightMm)
  );

  // ===== BẢNG I: KHUNG MA TRẬN (THEO PHỤ LỤC 1 CV 7991 / TT 27) =====
  const matrixHeaderRowCount =
    activeTypes.length === 0 ? 2 : hasObjective ? 4 : 3;
  const matrixTypeCols = activeTypes.length * 3;
  const matrixNumericCols = matrixTypeCols + 3;
  const matrixNumWeight = 59 / Math.max(1, matrixNumericCols);
  const matrixColWidths = allocateColumnWidths(usableWidthTwips, [
    3,
    14,
    18,
    ...Array.from({ length: matrixNumericCols }, () => matrixNumWeight),
    6,
  ]);
  const matrixTotalStart = 3 + matrixTypeCols;
  const matrixPctIdx = matrixTotalStart + 3;

  const matrixHeaderRows: TableRow[] = [];

  matrixHeaderRows.push(
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        makeCell("TT", {
          bold: true,
          rowSpan: matrixHeaderRowCount,
          shading: "E2E8F0",
          widthDxa: matrixColWidths[0],
          sizeHalfPt: 18,
          compact: true,
        }),
        makeCell(profile.labels.topic, {
          bold: true,
          rowSpan: matrixHeaderRowCount,
          shading: "E2E8F0",
          widthDxa: matrixColWidths[1],
          sizeHalfPt: 18,
        }),
        makeCell(profile.labels.content, {
          bold: true,
          rowSpan: matrixHeaderRowCount,
          shading: "E2E8F0",
          widthDxa: matrixColWidths[2],
          sizeHalfPt: 18,
        }),
        ...(activeTypes.length > 0
          ? [
              makeCell("Mức độ đánh giá", {
                bold: true,
                colSpan: matrixTypeCols,
                shading: "E2E8F0",
                widthDxa: spanWidth(matrixColWidths, 3, matrixTypeCols),
                sizeHalfPt: 18,
              }),
            ]
          : []),
        makeCell("Tổng", {
          bold: true,
          colSpan: 3,
          rowSpan: matrixHeaderRowCount - 1,
          shading: "E2E8F0",
          widthDxa: spanWidth(matrixColWidths, matrixTotalStart, 3),
          sizeHalfPt: 18,
          compact: true,
        }),
        makeCell("Tỉ lệ %\nđiểm", {
          bold: true,
          rowSpan: matrixHeaderRowCount,
          shading: "E2E8F0",
          widthDxa: matrixColWidths[matrixPctIdx],
          sizeHalfPt: 17,
          compact: true,
        }),
      ],
    })
  );

  if (activeTypes.length > 0) {
    const objSpan = objectiveTypes.length * 3;
    const essayStart = 3 + objSpan;
    matrixHeaderRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          ...(hasObjective
            ? [
                makeCell("TNKQ", {
                  bold: true,
                  colSpan: objSpan,
                  shading: "E2E8F0",
                  widthDxa: spanWidth(matrixColWidths, 3, objSpan),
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
                  widthDxa: spanWidth(matrixColWidths, essayStart, 3),
                  sizeHalfPt: 18,
                  compact: true,
                }),
              ]
            : []),
        ],
      })
    );
  }

  if (hasObjective) {
    matrixHeaderRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: objectiveTypes.map((qType, idx) =>
          makeCell(getMatrixColumnLabel(qType, config.standard), {
            bold: true,
            colSpan: 3,
            shading: "EDF2F7",
            widthDxa: spanWidth(matrixColWidths, 3 + idx * 3, 3),
            sizeHalfPt: 17,
            compact: true,
          })
        ),
      })
    );
  }

  matrixHeaderRows.push(
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        ...activeTypes.flatMap((_, typeIdx) =>
          COGNITIVE_LEVELS.map((level, lvlIdx) =>
            makeCell(levelLabels[level].short, {
              bold: true,
              shading: "F1F5F9",
              widthDxa: matrixColWidths[3 + typeIdx * 3 + lvlIdx],
              sizeHalfPt: 16,
              compact: true,
            })
          )
        ),
        ...COGNITIVE_LEVELS.map((level, lvlIdx) =>
          makeCell(levelLabels[level].short, {
            bold: true,
            shading: "E2E8F0",
            widthDxa: matrixColWidths[matrixTotalStart + lvlIdx],
            sizeHalfPt: 16,
            compact: true,
          })
        ),
      ],
    })
  );

  // Các hàng chủ đề / đơn vị kiến thức (để trống sạch nếu chưa điền)
  const topicRows = config.topics.map((row, idx) => {
    const rowSummary = getTopicLevelSummary(row, config, summary.totalPoints);
    return new TableRow({
      cantSplit: true,
      children: [
        makeCell(String(idx + 1), {
          widthDxa: matrixColWidths[0],
          sizeHalfPt: 18,
          compact: true,
        }),
        makeCell(row.topic.trim(), {
          align: AlignmentType.LEFT,
          bold: true,
          widthDxa: matrixColWidths[1],
          sizeHalfPt: 18,
        }),
        makeCell(row.content.trim(), {
          align: AlignmentType.LEFT,
          widthDxa: matrixColWidths[2],
          sizeHalfPt: 18,
        }),
        ...activeTypes.flatMap((qType, typeIdx) =>
          COGNITIVE_LEVELS.map((level, lvlIdx) => {
            const count = getTopicTypeLevelStats(row, qType, config).levels[level]
              .count;
            return makeCell(count > 0 ? String(count) : "", {
              widthDxa: matrixColWidths[3 + typeIdx * 3 + lvlIdx],
              sizeHalfPt: 18,
              compact: true,
            });
          })
        ),
        ...COGNITIVE_LEVELS.map((level, lvlIdx) =>
          makeCell(
            rowSummary.levels[level].count > 0
              ? String(rowSummary.levels[level].count)
              : "",
            {
              bold: true,
              shading: "F8FAFC",
              widthDxa: matrixColWidths[matrixTotalStart + lvlIdx],
              sizeHalfPt: 18,
              compact: true,
            }
          )
        ),
        makeCell(`${rowSummary.percent}%`, {
          bold: true,
          widthDxa: matrixColWidths[matrixPctIdx],
          sizeHalfPt: 18,
          compact: true,
        }),
      ],
    });
  });

  // 3 hàng tổng kết chuẩn Phụ lục 1: Tổng số câu / Tổng số điểm / Tỉ lệ %
  const matrixLeftSpanWidth = spanWidth(matrixColWidths, 0, 3);

  const totalQuestionsRow = new TableRow({
    cantSplit: true,
    children: [
      makeCell("Tổng số câu", {
        bold: true,
        colSpan: 3,
        shading: "F8FAFC",
        widthDxa: matrixLeftSpanWidth,
        sizeHalfPt: 18,
      }),
      ...activeTypes.flatMap((qType, typeIdx) =>
        COGNITIVE_LEVELS.map((level, lvlIdx) => {
          const sum = summary.byTypeAndLevel[qType][level].count;
          return makeCell(sum > 0 ? String(sum) : "0", {
            bold: true,
            shading: "F8FAFC",
            widthDxa: matrixColWidths[3 + typeIdx * 3 + lvlIdx],
            sizeHalfPt: 18,
            compact: true,
          });
        })
      ),
      ...COGNITIVE_LEVELS.map((level, lvlIdx) =>
        makeCell(String(summary.byLevel[level].count), {
          bold: true,
          shading: "EDF2F7",
          widthDxa: matrixColWidths[matrixTotalStart + lvlIdx],
          sizeHalfPt: 18,
          compact: true,
        })
      ),
      makeCell(String(summary.totalQuestions), {
        bold: true,
        shading: "E0E7FF",
        widthDxa: matrixColWidths[matrixPctIdx],
        sizeHalfPt: 18,
        compact: true,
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
        widthDxa: matrixLeftSpanWidth,
        sizeHalfPt: 18,
      }),
      ...activeTypes.map((qType, typeIdx) =>
        makeCell(formatScoreVi(summary.byType[qType].points), {
          bold: true,
          colSpan: 3,
          shading: "F8FAFC",
          widthDxa: spanWidth(matrixColWidths, 3 + typeIdx * 3, 3),
          sizeHalfPt: 18,
          compact: true,
        })
      ),
      ...COGNITIVE_LEVELS.map((level, lvlIdx) =>
        makeCell(formatScoreVi(summary.byLevel[level].points), {
          bold: true,
          shading: "EDF2F7",
          widthDxa: matrixColWidths[matrixTotalStart + lvlIdx],
          sizeHalfPt: 17,
          compact: true,
        })
      ),
      makeCell(formatScoreVi(summary.totalPoints), {
        bold: true,
        shading: "E0E7FF",
        widthDxa: matrixColWidths[matrixPctIdx],
        sizeHalfPt: 18,
        compact: true,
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
        widthDxa: matrixLeftSpanWidth,
        sizeHalfPt: 18,
      }),
      ...activeTypes.map((qType, typeIdx) =>
        makeCell(`${summary.byType[qType].percent}%`, {
          bold: true,
          colSpan: 3,
          shading: "F8FAFC",
          widthDxa: spanWidth(matrixColWidths, 3 + typeIdx * 3, 3),
          sizeHalfPt: 18,
          compact: true,
        })
      ),
      ...COGNITIVE_LEVELS.map((level, lvlIdx) =>
        makeCell(`${summary.byLevel[level].percent}%`, {
          bold: true,
          shading: "EDF2F7",
          widthDxa: matrixColWidths[matrixTotalStart + lvlIdx],
          sizeHalfPt: 17,
          compact: true,
        })
      ),
      makeCell(summary.totalPoints > 0 ? "100%" : "0%", {
        bold: true,
        shading: "E0E7FF",
        widthDxa: matrixColWidths[matrixPctIdx],
        sizeHalfPt: 18,
        compact: true,
      }),
    ],
  });

  const matrixTable = new Table({
    layout: TableLayoutType.FIXED,
    width: { size: usableWidthTwips, type: WidthType.DXA },
    columnWidths: matrixColWidths,
    borders: TABLE_BORDERS,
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
  const specTypeCols = activeTypes.length * 3;
  const specWeights =
    specTypeCols > 0
      ? [
          3,
          12,
          15,
          32,
          ...Array.from({ length: specTypeCols }, () => 38 / specTypeCols),
        ]
      : [3, 15, 22, 60];
  const specColWidths = allocateColumnWidths(usableWidthTwips, specWeights);

  const specHeaderRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        makeCell("TT", {
          bold: true,
          rowSpan: specHeaderRowCount,
          shading: "E2E8F0",
          widthDxa: specColWidths[0],
          sizeHalfPt: 18,
          compact: true,
        }),
        makeCell(profile.labels.topic, {
          bold: true,
          rowSpan: specHeaderRowCount,
          shading: "E2E8F0",
          widthDxa: specColWidths[1],
          sizeHalfPt: 18,
        }),
        makeCell(profile.labels.content, {
          bold: true,
          rowSpan: specHeaderRowCount,
          shading: "E2E8F0",
          widthDxa: specColWidths[2],
          sizeHalfPt: 18,
        }),
        makeCell(profile.labels.requirement, {
          bold: true,
          rowSpan: specHeaderRowCount,
          shading: "E2E8F0",
          widthDxa: specColWidths[3],
          sizeHalfPt: 18,
        }),
        ...(specTypeCols > 0
          ? [
              makeCell(profile.labels.allocation, {
                bold: true,
                colSpan: specTypeCols,
                shading: "E2E8F0",
                widthDxa: spanWidth(specColWidths, 4, specTypeCols),
                sizeHalfPt: 18,
              }),
            ]
          : []),
      ],
    }),
  ];

  if (specTypeCols > 0) {
    const objSpan = objectiveTypes.length * 3;
    const essayStart = 4 + objSpan;
    specHeaderRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          ...(hasObjective
            ? [
                makeCell("TNKQ", {
                  bold: true,
                  colSpan: objSpan,
                  shading: "E2E8F0",
                  widthDxa: spanWidth(specColWidths, 4, objSpan),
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
                  widthDxa: spanWidth(specColWidths, essayStart, 3),
                  sizeHalfPt: 17,
                  compact: true,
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
        children: objectiveTypes.map((qType, idx) =>
          makeCell(getMatrixColumnLabel(qType, config.standard), {
            bold: true,
            colSpan: 3,
            shading: "EDF2F7",
            widthDxa: spanWidth(specColWidths, 4 + idx * 3, 3),
            sizeHalfPt: 17,
            compact: true,
          })
        ),
      })
    );
  }

  if (specTypeCols > 0) {
    specHeaderRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: activeTypes.flatMap((_, typeIdx) =>
          COGNITIVE_LEVELS.map((level, lvlIdx) =>
            makeCell(levelLabels[level].short, {
              bold: true,
              shading: "F1F5F9",
              widthDxa: specColWidths[4 + typeIdx * 3 + lvlIdx],
              sizeHalfPt: 16,
              compact: true,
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
    const visibleLevels = allocated.length ? allocated : COGNITIVE_LEVELS;
    const reqParagraphs: Paragraph[] = visibleLevels.flatMap((level) => {
      const text = row.requirements[level]?.trim() ?? "";
      const lines = text ? text.split("\n") : [""];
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
        makeCell(String(idx + 1), {
          widthDxa: specColWidths[0],
          sizeHalfPt: 18,
          compact: true,
        }),
        makeCell(row.topic.trim(), {
          align: AlignmentType.LEFT,
          bold: true,
          widthDxa: specColWidths[1],
          sizeHalfPt: 18,
        }),
        makeCell(row.content.trim(), {
          align: AlignmentType.LEFT,
          widthDxa: specColWidths[2],
          sizeHalfPt: 18,
        }),
        makeRichCell(reqParagraphs, { widthDxa: specColWidths[3] }),
        ...activeTypes.flatMap((qType, typeIdx) =>
          COGNITIVE_LEVELS.map((level, lvlIdx) => {
            const count = getTopicTypeLevelStats(row, qType, config).levels[level]
              .count;
            return makeCell(count > 0 ? String(count) : "", {
              widthDxa: specColWidths[4 + typeIdx * 3 + lvlIdx],
              sizeHalfPt: 18,
              compact: true,
            });
          })
        ),
      ],
    });
  });

  const specLeftSpanWidth = spanWidth(specColWidths, 0, 4);

  const specFooterRows: TableRow[] =
    specTypeCols > 0
      ? [
          new TableRow({
            cantSplit: true,
            children: [
              makeCell("Tổng số câu", {
                bold: true,
                colSpan: 4,
                shading: "F8FAFC",
                widthDxa: specLeftSpanWidth,
                sizeHalfPt: 18,
              }),
              ...activeTypes.flatMap((qType, typeIdx) =>
                COGNITIVE_LEVELS.map((level, lvlIdx) => {
                  const sum = summary.byTypeAndLevel[qType][level].count;
                  return makeCell(sum > 0 ? String(sum) : "0", {
                    bold: true,
                    shading: "F8FAFC",
                    widthDxa: specColWidths[4 + typeIdx * 3 + lvlIdx],
                    sizeHalfPt: 18,
                    compact: true,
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
                widthDxa: specLeftSpanWidth,
                sizeHalfPt: 18,
              }),
              ...activeTypes.map((qType, typeIdx) =>
                makeCell(formatScoreVi(summary.byType[qType].points), {
                  bold: true,
                  colSpan: 3,
                  shading: "F8FAFC",
                  widthDxa: spanWidth(specColWidths, 4 + typeIdx * 3, 3),
                  sizeHalfPt: 18,
                  compact: true,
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
                widthDxa: specLeftSpanWidth,
                sizeHalfPt: 18,
              }),
              ...activeTypes.map((qType, typeIdx) =>
                makeCell(`${summary.byType[qType].percent}%`, {
                  bold: true,
                  colSpan: 3,
                  shading: "F8FAFC",
                  widthDxa: spanWidth(specColWidths, 4 + typeIdx * 3, 3),
                  sizeHalfPt: 18,
                  compact: true,
                })
              ),
            ],
          }),
        ]
      : [];

  const specTable = new Table({
    layout: TableLayoutType.FIXED,
    width: { size: usableWidthTwips, type: WidthType.DXA },
    columnWidths: specColWidths,
    borders: TABLE_BORDERS,
    rows: [...specHeaderRows, ...specRows, ...specFooterRows],
  });

  // ===== BẢNG III (TÙY CHỌN): PHÂN BỔ CÂU HỎI VÀ ĐIỂM THÀNH PHẦN DỰ KIẾN =====
  const detailColWidths = allocateColumnWidths(usableWidthTwips, [35, 15, 50]);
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
                { align: AlignmentType.LEFT, widthDxa: detailColWidths[0] }
              ),
              makeCell(`${formatScoreVi(plan.points)} điểm`, {
                widthDxa: detailColWidths[1],
              }),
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
                { align: AlignmentType.LEFT, widthDxa: detailColWidths[2] }
              ),
            ],
          })
      );
    })
  );

  const detailTable = new Table({
    layout: TableLayoutType.FIXED,
    width: { size: usableWidthTwips, type: WidthType.DXA },
    columnWidths: detailColWidths,
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell("Nội dung / Câu", {
            bold: true,
            shading: "E2E8F0",
            widthDxa: detailColWidths[0],
          }),
          makeCell("Điểm câu", {
            bold: true,
            shading: "E2E8F0",
            widthDxa: detailColWidths[1],
          }),
          makeCell("Mức độ nhận thức / Biểu điểm thành phần", {
            bold: true,
            shading: "E2E8F0",
            widthDxa: detailColWidths[2],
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

  const sigColWidths = allocateColumnWidths(usableWidthTwips, [1, 1, 1]);

  function makeSignatureCell(
    widthDxa: number,
    lines: {
      text: string;
      bold?: boolean;
      italics?: boolean;
      spaceBefore?: number;
    }[]
  ) {
    return new TableCell({
      borders: noBorders,
      width: { size: widthDxa, type: WidthType.DXA },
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
    layout: TableLayoutType.FIXED,
    width: { size: usableWidthTwips, type: WidthType.DXA },
    columnWidths: sigColWidths,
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
          makeSignatureCell(sigColWidths[0], [
            { text: " ", spaceBefore: 0 },
            { text: profile.signatureLabels[0], bold: true },
            { text: "(Ký, ghi rõ họ tên)", italics: true },
            { text: " ", spaceBefore: 480 },
          ]),
          makeSignatureCell(sigColWidths[1], [
            { text: " ", spaceBefore: 0 },
            { text: profile.signatureLabels[1], bold: true },
            { text: "(Ký, ghi rõ họ tên)", italics: true },
            { text: " ", spaceBefore: 480 },
          ]),
          makeSignatureCell(sigColWidths[2], [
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

  const trimmedTitle = meta.title.trim();
  const fullDocumentTitle = trimmedTitle
    ? `${profile.labels.documentTitle}: ${trimmedTitle.toUpperCase()}`
    : profile.labels.documentTitle;
  const periodSubtitle = config.assessmentPeriod
    ? `  —  Thời điểm: ${ASSESSMENT_PERIOD_LABELS[config.assessmentPeriod]}`
    : "";

  // Chú thích ngắn chuẩn theo Phụ lục 1 CV 7991 / Điều 7 TT 27 (không in cảnh báo hệ thống/chữ cam)
  const officialFootnote =
    config.standard === "cv7991"
      ? new Paragraph({
          spacing: { before: 100, after: 140 },
          children: [
            new TextRun({
              text: "Chú thích (Phụ lục 1 — Công văn 7991/BGDĐT-GDTrH): ",
              font: FONT_NAME,
              size: 19,
              bold: true,
              italics: true,
            }),
            new TextRun({
              text: "Dạng “Đúng – Sai” mỗi câu gồm 4 ý (nhận định), học sinh chọn đúng hoặc sai cho từng ý. Đối với môn học không sử dụng dạng câu hỏi Trả lời ngắn thì chuyển toàn bộ số điểm sang dạng “Đúng – Sai”.",
              font: FONT_NAME,
              size: 19,
              italics: true,
            }),
          ],
        })
      : new Paragraph({
          spacing: { before: 100, after: 140 },
          children: [
            new TextRun({
              text: "Lưu ý (Điều 7 — Thông tư 27/2020/TT-BGDĐT): ",
              font: FONT_NAME,
              size: 19,
              bold: true,
              italics: true,
            }),
            new TextRun({
              text: "Bài kiểm tra định kì gồm 3 mức (Mức 1, Mức 2, Mức 3); chấm theo thang điểm 10, không cho điểm thập phân trên tổng điểm bài kiểm tra.",
              font: FONT_NAME,
              size: 19,
              italics: true,
            }),
          ],
        });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              // docx tự đảo chiều rộng/cao khi orientation=landscape.
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
              orientation: isLandscape
                ? PageOrientation.LANDSCAPE
                : PageOrientation.PORTRAIT,
            },
            margin: {
              top: convertMillimetersToTwip(marginTopMm),
              bottom: convertMillimetersToTwip(marginBottomMm),
              left: convertMillimetersToTwip(marginLeftMm),
              right: convertMillimetersToTwip(marginRightMm),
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
                text: fullDocumentTitle,
                font: FONT_NAME,
                size: 26,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 180 },
            children: [
              new TextRun({
                text: `Môn: ${meta.subject || ".............."}  —  Khối: ${meta.grade || "........"}${periodSubtitle}  —  Thời gian làm bài: ${meta.durationMinutes} phút`,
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
          officialFootnote,
          ...(profile.sections.specification
            ? [
                new Paragraph({
                  keepNext: true,
                  spacing: { before: 120, after: 100 },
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
            spacing: { before: 180, after: 40 },
            children: [],
          }),
          ...(profile.sections.signatures ? [signatureTable] : []),
        ],
      },
    ],
  });

  return await Packer.toBlob(doc);
}
