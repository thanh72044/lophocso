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
  type ExamMatrixConfig,
} from "@/lib/exams/matrix";

export interface MatrixExportMeta {
  title: string;
  subject: string;
  grade: string;
  schoolName?: string;
  teacherName?: string;
  durationMinutes: number;
  isPro: boolean;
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
      top: 60,
      bottom: 60,
      left: 70,
      right: 70,
    },
    children: [
      new Paragraph({
        alignment: options?.align ?? AlignmentType.CENTER,
        children: [
          new TextRun({
            text,
            font: FONT_NAME,
            size: options?.sizeHalfPt ?? 20, // 10pt mặc định cho bảng nhiều cột
            bold: options?.bold ?? false,
          }),
        ],
      }),
    ],
  });
}

export async function buildMatrixDocxBlob(
  config: ExamMatrixConfig,
  meta: MatrixExportMeta
): Promise<Blob> {
  const summary = calculateMatrixSummary(config);
  const activeTypes = getActiveQuestionTypes(config);
  const levelLabels = getCognitiveLabels(config.standard);
  const standardName =
    config.standard === "tt27"
      ? "Thông tư 27 (Tiểu học)"
      : "Công văn 7991 (THCS / THPT)";
  const typeColWidthPct = Math.max(12, Math.floor(56 / activeTypes.length));

  // Hàng tiêu đề 1 của Bảng Ma trận
  const headerRow1 = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makeCell("TT", { bold: true, rowSpan: 2, shading: "E2E8F0", widthPct: 4 }),
      makeCell("Chủ đề / Nội dung kiến thức", {
        bold: true,
        rowSpan: 2,
        shading: "E2E8F0",
        widthPct: 22,
      }),
      ...activeTypes.map((qType) =>
        makeCell(
          `${QUESTION_TYPE_LABELS[qType].short}\n(${formatScoreVi(config.pointsPerQuestion[qType])}đ/câu)`,
          { bold: true, colSpan: 3, shading: "E2E8F0", widthPct: typeColWidthPct }
        )
      ),
      makeCell("Tổng câu", {
        bold: true,
        rowSpan: 2,
        shading: "E2E8F0",
        widthPct: 9,
      }),
      makeCell("Tổng điểm", {
        bold: true,
        rowSpan: 2,
        shading: "E2E8F0",
        widthPct: 9,
      }),
    ],
  });

  // Hàng tiêu đề 2 (NB / TH / VD cho mỗi dạng)
  const headerRow2 = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: activeTypes.flatMap(() =>
      COGNITIVE_LEVELS.map((level) =>
        makeCell(levelLabels[level].short, {
          bold: true,
          shading: "F1F5F9",
          sizeHalfPt: 17,
        })
      )
    ),
  });

  // Các hàng chủ đề
  const topicRows = config.topics.map((row, idx) => {
    const totals = summary.topicTotals[row.id] ?? { count: 0, points: 0 };
    return new TableRow({
      cantSplit: true,
      children: [
        makeCell(String(idx + 1)),
        makeCell(row.topic || `Chủ đề ${idx + 1}`, {
          align: AlignmentType.LEFT,
          bold: true,
        }),
        ...activeTypes.flatMap((qType) =>
          COGNITIVE_LEVELS.map((level) => {
            const count = row.counts[qType][level] || 0;
            return makeCell(count > 0 ? String(count) : "");
          })
        ),
        makeCell(String(totals.count), { bold: true }),
        makeCell(formatScoreVi(totals.points), { bold: true }),
      ],
    });
  });

  // Hàng tổng số câu
  const totalQuestionsRow = new TableRow({
    cantSplit: true,
    children: [
      makeCell("Tổng số câu", {
        bold: true,
        colSpan: 2,
        shading: "F8FAFC",
      }),
      ...activeTypes.flatMap((qType) =>
        COGNITIVE_LEVELS.map((level) => {
          const sum = config.topics.reduce(
            (acc, row) => acc + (row.counts[qType][level] || 0),
            0
          );
          return makeCell(sum > 0 ? String(sum) : "0", {
            bold: true,
            shading: "F8FAFC",
          });
        })
      ),
      makeCell(String(summary.totalQuestions), {
        bold: true,
        shading: "E0E7FF",
      }),
      makeCell("", { shading: "F8FAFC" }),
    ],
  });

  // Hàng tổng điểm từng phần
  const totalPointsRow = new TableRow({
    cantSplit: true,
    children: [
      makeCell("Tổng số điểm", {
        bold: true,
        colSpan: 2,
        shading: "F8FAFC",
      }),
      ...activeTypes.map((qType) =>
        makeCell(
          `${formatScoreVi(summary.byType[qType].points)} (${summary.byType[qType].percent}%)`,
          { bold: true, colSpan: 3, shading: "F8FAFC" }
        )
      ),
      makeCell("100%", { bold: true, shading: "F8FAFC" }),
      makeCell(formatScoreVi(summary.totalPoints), {
        bold: true,
        shading: "E0E7FF",
      }),
    ],
  });

  const matrixTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      headerRow1,
      headerRow2,
      ...topicRows,
      totalQuestionsRow,
      totalPointsRow,
    ],
  });

  // Bảng Bản Đặc tả
  const specHeader = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makeCell("TT", { bold: true, shading: "E2E8F0", widthPct: 5 }),
      makeCell("Chủ đề / Nội dung", {
        bold: true,
        shading: "E2E8F0",
        widthPct: 24,
      }),
      makeCell("Yêu cầu cần đạt / Mô tả kiến thức", {
        bold: true,
        shading: "E2E8F0",
        widthPct: 43,
      }),
      makeCell("Phân bổ số câu theo mức độ", {
        bold: true,
        shading: "E2E8F0",
        widthPct: 28,
      }),
    ],
  });

  const specRows = config.topics.map((row, idx) => {
    const details: string[] = [];
    for (const qType of activeTypes) {
      const parts = COGNITIVE_LEVELS.map((level) => {
        const count = row.counts[qType][level] || 0;
        return count > 0 ? `${count} ${levelLabels[level].short}` : null;
      }).filter(Boolean);
      if (parts.length > 0) {
        details.push(`${QUESTION_TYPE_LABELS[qType].short}: ${parts.join(", ")}`);
      }
    }

    return new TableRow({
      cantSplit: true,
      children: [
        makeCell(String(idx + 1)),
        makeCell(row.topic || `Chủ đề ${idx + 1}`, {
          align: AlignmentType.LEFT,
          bold: true,
        }),
        makeCell(row.requirement || "(Chưa nhập yêu cầu cần đạt)", {
          align: AlignmentType.LEFT,
        }),
        makeCell(details.join(" | ") || "0 câu", {
          align: AlignmentType.LEFT,
        }),
      ],
    });
  });

  const specTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [specHeader, ...specRows],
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
            { text: "DUYỆT CỦA BAN GIÁM HIỆU", bold: true },
            { text: "(Ký, ghi rõ họ tên)", italics: true },
            { text: " ", spaceBefore: 480 },
          ]),
          makeSignatureCell([
            { text: " ", spaceBefore: 0 },
            { text: "TỔ TRƯỞNG CHUYÊN MÔN", bold: true },
            { text: "(Ký, ghi rõ họ tên)", italics: true },
            { text: " ", spaceBefore: 480 },
          ]),
          makeSignatureCell([
            { text: "Ngày ..... tháng ..... năm 20.....", italics: true },
            { text: "NGƯỜI RA ĐỀ", bold: true },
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

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              // Khổ giấy A4 dọc mặc định chuẩn trường học VN
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
              orientation: PageOrientation.PORTRAIT,
            },
            margin: {
              top: convertMillimetersToTwip(15),
              bottom: convertMillimetersToTwip(15),
              left: convertMillimetersToTwip(18),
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
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: (meta.schoolName?.trim() || "TRƯỜNG .........................").toUpperCase(),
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
                text: `MA TRẬN & BẢN ĐẶC TẢ ĐỀ KIỂM TRA: ${meta.title.toUpperCase()}`,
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
                text: `Môn: ${meta.subject || "..."}  —  Khối: ${meta.grade || "..."}  —  Thời gian: ${meta.durationMinutes} phút  —  Chuẩn: ${standardName}`,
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
                text: "I. KHUNG MA TRẬN ĐỀ KIỂM TRA",
                font: FONT_NAME,
                size: 24,
                bold: true,
              }),
            ],
          }),
          matrixTable,
          new Paragraph({
            spacing: { before: 120, after: 200 },
            children: [
              new TextRun({
                text: `Tỷ lệ mức độ: ${COGNITIVE_LEVELS.map(
                  (level) =>
                    `${levelLabels[level].full}: ${summary.byLevel[level].percent}% (${formatScoreVi(summary.byLevel[level].points)} điểm)`
                ).join("  |  ")}`,
                font: FONT_NAME,
                size: 20,
                italics: true,
              }),
            ],
          }),
          new Paragraph({
            keepNext: true,
            spacing: { before: 140, after: 100 },
            children: [
              new TextRun({
                text: "II. BẢN ĐẶC TẢ ĐỀ KIỂM TRA",
                font: FONT_NAME,
                size: 24,
                bold: true,
              }),
            ],
          }),
          specTable,
          new Paragraph({
            keepNext: true,
            spacing: { before: 160, after: 40 },
            children: [],
          }),
          signatureTable,
        ],
      },
    ],
  });

  return await Packer.toBlob(doc);
}

