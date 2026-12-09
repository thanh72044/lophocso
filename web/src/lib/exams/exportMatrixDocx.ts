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
  getQuestionPartLabel,
  getQuestionItemLabel,
  getQuestionPlans,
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
    children: text.split("\n").map((line) =>
      new Paragraph({
        alignment: options?.align ?? AlignmentType.CENTER,
        children: [
          new TextRun({
            text: line,
            font: FONT_NAME,
            size: options?.sizeHalfPt ?? 20, // 10pt mặc định cho bảng nhiều cột
            bold: options?.bold ?? false,
          }),
        ],
      })
    ),
  });
}

export async function buildMatrixDocxBlob(
  config: ExamMatrixConfig,
  meta: MatrixExportMeta
): Promise<Blob> {
  const validation = validateMatrix(config, meta);
  if (!meta.draft && !validation.canFinalize) throw new Error(validation.errors.join(" "));
  const summary = calculateMatrixSummary(config);
  const profile = normalizeDocumentProfile(config.documentProfile, config.standard);
  const activeTypes = getActiveQuestionTypes(config);
  const levelLabels = getCognitiveLabels(config.standard);
  const standardName =
    config.standard === "tt27"
      ? "Thông tư 27 (Tiểu học)"
      : "Công văn 7991 (THCS / THPT)";
  const typeColWidthPct = 56 / Math.max(1, activeTypes.length);

  // Hàng tiêu đề 1 của Bảng Ma trận
  const headerRow1 = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makeCell("TT", { bold: true, rowSpan: 2, shading: "E2E8F0", widthPct: 4 }),
      makeCell(profile.labels.topic, {
        bold: true,
        rowSpan: 2,
        shading: "E2E8F0",
        widthPct: 22,
      }),
      ...activeTypes.map((qType) =>
        makeCell(
          `${QUESTION_TYPE_LABELS[qType].short}\n${qType === "essay" || qType === "true_false_4" ? `(${getQuestionItemLabel(qType)}; điểm riêng)` : `(${formatScoreVi(config.pointsPerQuestion[qType])}đ/câu)`}`,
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
        makeCell(`${row.topic || `Chủ đề ${idx + 1}`}\n${row.content || "(Chưa nhập đơn vị nội dung)"}`, {
          align: AlignmentType.LEFT,
          bold: true,
        }),
        ...activeTypes.flatMap((qType) =>
          COGNITIVE_LEVELS.map((level) => {
            const count = getTopicTypeLevelStats(row, qType, config).levels[level].count;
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
      makeCell("Tổng đơn vị đánh giá", {
        bold: true,
        colSpan: 2,
        shading: "F8FAFC",
      }),
      ...activeTypes.flatMap((qType) =>
        COGNITIVE_LEVELS.map((level) => {
          const sum = summary.byTypeAndLevel[qType][level].count;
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
      makeCell(summary.totalPoints > 0 ? "100%" : "0%", { bold: true, shading: "F8FAFC" }),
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
      makeCell(profile.labels.topic, {
        bold: true,
        shading: "E2E8F0",
        widthPct: 24,
      }),
      makeCell(profile.labels.requirement, {
        bold: true,
        shading: "E2E8F0",
        widthPct: 43,
      }),
      makeCell(profile.labels.allocation, {
        bold: true,
        shading: "E2E8F0",
        widthPct: 28,
      }),
    ],
  });

  const specRows = config.topics.flatMap((row, idx) => {
    const allocated = COGNITIVE_LEVELS.filter((level) => activeTypes.some((type) => getTopicTypeLevelStats(row, type, config).levels[level].count > 0));
    // Khung trống cũng có ô để thầy cô điền tiếp trong Word.
    return (allocated.length ? allocated : COGNITIVE_LEVELS).map((level) => {
      const details = activeTypes.flatMap((type) => {
        const count = getTopicTypeLevelStats(row, type, config).levels[level].count;
        return count > 0 ? [`${QUESTION_TYPE_LABELS[type].short}: ${count} ${getQuestionItemLabel(type)}`] : [];
      });
      return new TableRow({
        cantSplit: true,
        children: [
          makeCell(String(idx + 1)),
          makeCell(`${row.topic || `Chủ đề ${idx + 1}`}\n${row.content || "(Chưa nhập đơn vị nội dung)"}`, {
            align: AlignmentType.LEFT,
            bold: true,
          }),
          makeCell(`${levelLabels[level].full}\n${row.requirements[level] || "(Chưa nhập yêu cầu cần đạt theo mức độ)"}${profile.sections.competency && row.competencyCodes ? `\nNăng lực: ${row.competencyCodes}` : ""}`, {
            align: AlignmentType.LEFT,
          }),
          makeCell(details.join("\n"), { align: AlignmentType.LEFT }),
        ],
      });
    });
  });

  const questionDetailRows = config.topics.flatMap((row) => activeTypes.flatMap((type) => {
    if (type !== "essay" && type !== "true_false_4") return [];
    return getQuestionPlans(row, type, config).map((plan, index) => new TableRow({
      cantSplit: true,
      children: [
        makeCell(`${row.topic}\n${row.content}\n${QUESTION_TYPE_LABELS[type].short} — câu ${index + 1}`, { align: AlignmentType.LEFT }),
        makeCell(`${formatScoreVi(plan.points)} điểm`),
        makeCell(plan.parts.length > 0 ? plan.parts.map((part) => `${getQuestionPartLabel(type)} ${part.label}: ${levelLabels[part.level].full}${type === "essay" || config.trueFalseScoring === "per_statement" ? ` — ${formatScoreVi(part.points)} điểm` : ""}`).join("\n") : levelLabels[plan.level].full, { align: AlignmentType.LEFT }),
      ],
    }));
  }));
  const detailTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [new TableRow({ tableHeader: true, children: [makeCell("Nội dung / Câu", { bold: true }), makeCell("Điểm câu", { bold: true }), makeCell("Mức độ nhận thức / Biểu điểm thành phần", { bold: true })] }), ...questionDetailRows],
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

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
               // docx tự đảo chiều rộng/cao khi orientation=landscape.
               width: convertMillimetersToTwip(210),
               height: convertMillimetersToTwip(297),
               orientation: profile.orientation === "landscape" ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
                top: convertMillimetersToTwip(20),
                bottom: convertMillimetersToTwip(20),
                left: convertMillimetersToTwip(25),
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
            children: [new TextRun({
              text: meta.draft ? "BẢN NHÁP — CHƯA HOÀN THIỆN CẤU HÌNH" : "ĐÃ KIỂM TRA CẤU HÌNH — CẦN DUYỆT CHUYÊN MÔN",
              font: FONT_NAME, size: 22, bold: true, color: meta.draft ? "B45309" : "166534",
            })],
          }),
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
                text: `Môn: ${meta.subject || "..."}  —  Khối: ${meta.grade || "..."}  —  Thời gian: ${meta.durationMinutes} phút  —  Chế độ: ${standardName}`,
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
          ...COGNITIVE_LEVELS.map((level) => new Paragraph({ children: [new TextRun({ text: `${levelLabels[level].full}: ${getCognitiveDescriptions(config.standard)[level]}`, font: FONT_NAME, size: 20 })] })),
          new Paragraph({
            spacing: { before: 100, after: 100 },
            children: [new TextRun({ text: `Tổng: ${summary.totalQuestions} câu độc lập / ${summary.totalItems} đơn vị đánh giá. Đơn vị đánh giá là câu không chia nhỏ, nhận định Đúng/Sai hoặc phần trả lời tự luận; không cộng các nhận định thành số câu độc lập.`, font: FONT_NAME, size: 20 })],
          }),
          ...(profile.sections.guidance ? [new Paragraph({
            children: [new TextRun({ text: `Thời điểm: ${ASSESSMENT_PERIOD_LABELS[config.assessmentPeriod]}. Căn cứ áp dụng: ${config.guidanceReference || "(Chưa ghi)"}. Mẫu của sản phẩm chỉ để tham khảo, không phải cấu trúc bắt buộc cho mọi môn/lớp.`, font: FONT_NAME, size: 20 })],
          })] : []),
          ...(config.starterTemplate ? [new Paragraph({ children: [new TextRun({ text: `Nguồn mẫu/bản sao: ${config.starterTemplate.name}. ${config.starterTemplate.contentReviewed ? "Giáo viên đã xác nhận rà soát nội dung trong phiên làm việc; không phải chứng nhận chuyên môn/pháp lý của phần mềm." : "Chưa xác nhận rà soát nội dung; không dùng trực tiếp nội dung minh họa làm đề chính thức."}`, font: FONT_NAME, size: 20, italics: true })] })] : []),
          ...(summary.byType.true_false_4.count > 0 ? [new Paragraph({ children: [new TextRun({ text: `Cách chấm Đúng/Sai: ${TRUE_FALSE_SCORING_LABELS[config.trueFalseScoring]}.`, font: FONT_NAME, size: 20 })] })] : []),
          ...validation.warnings.map((warning) => new Paragraph({ children: [new TextRun({ text: warning, font: FONT_NAME, size: 20, italics: true })] })),
          ...(meta.draft ? validation.issues.flatMap((issue) => [
            new Paragraph({ keepNext: true, children: [new TextRun({ text: `Cần bổ sung: ${issue.message}`, font: FONT_NAME, size: 20, color: "B45309" })] }),
            new Paragraph({ children: [new TextRun({ text: `Vị trí: ${issue.location}. ${issue.hint}`, font: FONT_NAME, size: 20, color: "B45309" })] }),
          ]) : []),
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
          ...(profile.sections.specification ? [new Paragraph({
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
          specTable] : []),
          ...(profile.sections.questionDetails && questionDetailRows.length > 0 ? [
            new Paragraph({ keepNext: true, spacing: { before: 160, after: 100 }, children: [new TextRun({ text: "III. PHÂN BỔ CÂU HỎI VÀ ĐIỂM THÀNH PHẦN DỰ KIẾN", font: FONT_NAME, size: 24, bold: true })] }),
            detailTable,
          ] : []),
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

