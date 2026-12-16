import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  Packer,
  PageNumber,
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
  type ISectionOptions,
} from "docx";
import {
  formatScoreVi,
  type QuestionType,
  type StandardType,
} from "./matrix";
import {
  OPTION_LETTERS,
  STATEMENT_LETTERS,
  extractQuestionImage,
  normalizeAnswerData,
  type EssayAnswerData,
  type MultipleChoiceAnswerData,
  type TrueFalse4AnswerData,
} from "./questions";
import type { ShuffledExamSection, ShuffledExamVariant } from "./shuffleExam";

export interface ExamDocxExportMeta {
  title: string;
  subject: string;
  grade: string;
  schoolName?: string;
  teacherName?: string;
  durationMinutes: number;
  standard: StandardType;
  isPro: boolean;
  includeAnswerKey?: boolean;
  includeExplanations?: boolean;
}

const FONT_NAME = "Times New Roman";
const BODY_SIZE_HALF_PT = 26; // 13pt chuẩn đề thi Việt Nam
const SMALL_SIZE_HALF_PT = 22; // 11pt cho bảng đáp án & ghi chú
const FOOTER_SIZE_HALF_PT = 18; // 9pt cho chân trang

const ROMAN_NUMERALS = ["I", "II", "III", "IV", "V"] as const;

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

const OUTER_BORDER = {
  style: BorderStyle.SINGLE,
  size: 8,
  space: 0,
  color: "000000",
};
const INNER_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  space: 0,
  color: "475569",
};
const GRID_BORDERS = {
  top: OUTER_BORDER,
  bottom: OUTER_BORDER,
  left: OUTER_BORDER,
  right: OUTER_BORDER,
  insideHorizontal: INNER_BORDER,
  insideVertical: INNER_BORDER,
};

const BOX_BORDERS = {
  top: OUTER_BORDER,
  bottom: OUTER_BORDER,
  left: OUTER_BORDER,
  right: OUTER_BORDER,
};

const PAGE_MARGINS = {
  top: convertMillimetersToTwip(18),
  bottom: convertMillimetersToTwip(18),
  left: convertMillimetersToTwip(20),
  right: convertMillimetersToTwip(15),
};

const LATEX_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\\left\s*/g, ""],
  [/\\right\s*/g, ""],
  [/\\cdot\b/g, "·"],
  [/\\times\b/g, "×"],
  [/\\div\b/g, "÷"],
  [/\\pm\b/g, "±"],
  [/\\mp\b/g, "∓"],
  [/\\leq?\b/g, "≤"],
  [/\\geq?\b/g, "≥"],
  [/\\neq?\b/g, "≠"],
  [/\\approx\b/g, "≈"],
  [/\\equiv\b/g, "≡"],
  [/\\infty\b/g, "∞"],
  [/\\pi\b/g, "π"],
  [/\\Delta\b/g, "Δ"],
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\theta\b/g, "θ"],
  [/\\lambda\b/g, "λ"],
  [/\\Omega\b/g, "Ω"],
  [/\\omega\b/g, "ω"],
  [/\\mu\b/g, "μ"],
  [/\\Rightarrow\b/g, "⇒"],
  [/\\Leftrightarrow\b/g, "⇔"],
  [/\\rightarrow\b|\\to\b/g, "→"],
  [/\\in\b/g, "∈"],
  [/\\notin\b/g, "∉"],
  [/\\subset\b/g, "⊂"],
  [/\\cup\b/g, "∪"],
  [/\\cap\b/g, "∩"],
  [/\\forall\b/g, "∀"],
  [/\\exists\b/g, "∃"],
  [/\\angle\b/g, "∠"],
  [/\\perp\b/g, "⊥"],
  [/\\parallel\b/g, "∥"],
  [/\\triangle\b/g, "△"],
  [/\^\s*\\circ\b/g, "°"],
  [/\\circ\b/g, "°"],
  [/\\,/g, " "],
  [/\\;/g, " "],
  [/\\quad\b/g, "  "],
  [/\\text\{([^}]*)\}/g, "$1"],
  [/\\mathrm\{([^}]*)\}/g, "$1"],
  [/\\textbf\{([^}]*)\}/g, "$1"],
  [/\\overline\{([^}]*)\}/g, "$1"],
  [/\\vec\{([^}]*)\}/g, "$1"],
];

/** Chuyển đổi biểu thức LaTeX cơ bản sang chuỗi sạch dễ đọc cho Microsoft Word. */
export function simplifyLatexExpression(expr: string): string {
  let out = expr.trim();

  // Xử lý \frac{a}{b} (lặp tối đa 3 lần cho phân số lồng nhẹ)
  for (let i = 0; i < 3; i++) {
    const next = out.replace(
      /\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g,
      (_, num: string, den: string) => {
        const cleanNum = num.trim();
        const cleanDen = den.trim();
        const wrapNum = /[+\-\s]/.test(cleanNum) ? `(${cleanNum})` : cleanNum;
        const wrapDen = /[+\-\s]/.test(cleanDen) ? `(${cleanDen})` : cleanDen;
        return `${wrapNum}/${wrapDen}`;
      }
    );
    if (next === out) break;
    out = next;
  }

  // Xử lý \sqrt[n]{x} và \sqrt{x}
  out = out.replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, "$1√($2)");
  out = out.replace(/\\sqrt\{([^{}]+)\}/g, (_, inner: string) => {
    const t = inner.trim();
    return /^[a-zA-Z0-9]+$/.test(t) ? `√${t}` : `√(${t})`;
  });

  for (const [pattern, replacement] of LATEX_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }

  return out.replace(/\s{2,}/g, " ").trim();
}

/** Chuyển nội dung chứa `$...$` / `$$...$$` thành mảng `TextRun` (hỗ trợ số mũ & chỉ số dưới thật). */
export function buildFormattedTextRuns(
  rawText: string,
  style?: {
    bold?: boolean;
    italics?: boolean;
    size?: number;
    color?: string;
  }
): TextRun[] {
  const size = style?.size ?? BODY_SIZE_HALF_PT;
  const runs: TextRun[] = [];
  const mathRegex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

  const pushPlain = (text: string) => {
    if (!text) return;
    runs.push(
      new TextRun({
        text,
        font: FONT_NAME,
        size,
        bold: style?.bold,
        italics: style?.italics,
        color: style?.color,
      })
    );
  };

  const pushMath = (rawMath: string) => {
    const simplified = simplifyLatexExpression(rawMath);
    // Tách mũ `^{...}` / `^2` và chỉ số dưới `_{...}` / `_1` thành TextRun thật trong Word
    const scriptRegex = /(\^\{([^}]+)\}|\^([a-zA-Z0-9+-])|_\{([^}]+)\}|_([a-zA-Z0-9]))/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = scriptRegex.exec(simplified)) !== null) {
      if (match.index > last) {
        pushPlain(simplified.slice(last, match.index));
      }
      const sup = match[2] ?? match[3];
      const sub = match[4] ?? match[5];
      if (sup !== undefined) {
        runs.push(
          new TextRun({
            text: sup,
            font: FONT_NAME,
            size,
            bold: style?.bold,
            italics: style?.italics,
            color: style?.color,
            superScript: true,
          })
        );
      } else if (sub !== undefined) {
        runs.push(
          new TextRun({
            text: sub,
            font: FONT_NAME,
            size,
            bold: style?.bold,
            italics: style?.italics,
            color: style?.color,
            subScript: true,
          })
        );
      }
      last = match.index + match[0].length;
    }
    if (last < simplified.length) {
      pushPlain(simplified.slice(last));
    }
  };

  let cursor = 0;
  let m: RegExpExecArray | null;
  while ((m = mathRegex.exec(rawText)) !== null) {
    if (m.index > cursor) {
      pushPlain(rawText.slice(cursor, m.index));
    }
    const mathContent = m[1] ?? m[2] ?? "";
    pushMath(mathContent);
    cursor = m.index + m[0].length;
  }
  if (cursor < rawText.length) {
    pushPlain(rawText.slice(cursor));
  }

  return runs.length > 0 ? runs : [new TextRun({ text: "", font: FONT_NAME, size })];
}

/** Chuyển chuỗi có LaTeX sang text thuần để đo độ dài bố trí phương án A/B/C/D. */
function plainMeasureText(rawText: string): string {
  return rawText
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, m: string) => simplifyLatexExpression(m))
    .replace(/\$([^$\n]+?)\$/g, (_, m: string) => simplifyLatexExpression(m))
    .trim();
}

/** Đọc nhanh kích thước width x height từ header nhị phân PNG / GIF / JPEG để giữ đúng tỷ lệ ảnh trong Word. */
function readImageDimensions(
  buffer: Buffer,
  type: "png" | "jpg" | "gif"
): { width: number; height: number } {
  if (type === "png" && buffer.length >= 24) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }

  if (type === "gif" && buffer.length >= 10) {
    const width = buffer.readUInt16LE(6);
    const height = buffer.readUInt16LE(8);
    if (width > 0 && height > 0) return { width, height };
  }

  if (type === "jpg" && buffer.length >= 4) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buffer[offset + 1];
      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof) {
        const height = buffer.readUInt16BE(offset + 5);
        const width = buffer.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) return { width, height };
        break;
      }
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) {
        offset += 2;
      } else {
        const segLen = buffer.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  }

  return { width: 360, height: 220 };
}

function buildQuestionImageParagraphs(
  imageUrl: string | undefined,
  imageCaption: string | undefined
): Paragraph[] {
  if (!imageUrl || !imageUrl.startsWith("data:image/")) return [];
  const match = /^data:image\/(png|jpeg|jpg|gif);base64,([A-Za-z0-9+/=]+)$/i.exec(
    imageUrl
  );
  if (!match) return [];

  const rawSubtype = match[1].toLowerCase();
  const docxType: "png" | "jpg" | "gif" =
    rawSubtype === "png" ? "png" : rawSubtype === "gif" ? "gif" : "jpg";
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0) return [];

  const natural = readImageDimensions(buffer, docxType);
  const maxWidth = 380;
  const maxHeight = 250;
  const scale = Math.min(
    1,
    maxWidth / Math.max(1, natural.width),
    maxHeight / Math.max(1, natural.height)
  );
  const width = Math.max(40, Math.round(natural.width * scale));
  const height = Math.max(30, Math.round(natural.height * scale));

  const paragraphs: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: imageCaption ? 40 : 100 },
      children: [
        new ImageRun({
          type: docxType,
          data: buffer,
          transformation: { width, height },
        }),
      ],
    }),
  ];

  if (imageCaption) {
    paragraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 100 },
        children: buildFormattedTextRuns(imageCaption, {
          italics: true,
          size: SMALL_SIZE_HALF_PT,
        }),
      })
    );
  }

  return paragraphs;
}

function getSectionHeading(
  questionType: QuestionType,
  partIndex: number,
  itemCount: number,
  standard: StandardType
): { heading: string; instruction: string } {
  const roman = ROMAN_NUMERALS[partIndex - 1] ?? String(partIndex);
  switch (questionType) {
    case "multiple_choice":
      return {
        heading: `PHẦN ${roman}. Câu trắc nghiệm nhiều phương án lựa chọn`,
        instruction:
          standard === "tt27"
            ? `Khoanh tròn vào chữ cái đặt trước câu trả lời đúng (từ câu 1 đến câu ${itemCount}).`
            : `Thí sinh trả lời từ câu 1 đến câu ${itemCount}. Mỗi câu hỏi thí sinh chỉ chọn một phương án.`,
      };
    case "true_false_4":
      return {
        heading: `PHẦN ${roman}. Câu trắc nghiệm đúng sai`,
        instruction: `Thí sinh trả lời từ câu 1 đến câu ${itemCount}. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.`,
      };
    case "short_answer":
      return {
        heading: `PHẦN ${roman}. ${
          standard === "tt27"
            ? "Điền khuyết / Trả lời ngắn"
            : "Câu trắc nghiệm trả lời ngắn"
        }`,
        instruction: `Thí sinh trả lời từ câu 1 đến câu ${itemCount}.`,
      };
    case "essay":
      return {
        heading: `PHẦN ${roman}. Tự luận`,
        instruction: `Thí sinh trình bày lời giải chi tiết từ câu 1 đến câu ${itemCount}.`,
      };
  }
}

function buildExamHeaderBlocks(
  variant: ShuffledExamVariant,
  meta: ExamDocxExportMeta
): Array<Paragraph | Table> {
  const schoolLine = meta.schoolName?.trim()
    ? meta.schoolName.trim().toUpperCase()
    : "TRƯỜNG ........................................";
  const examTitle = (meta.title || "ĐỀ KIỂM TRA ĐỊNH KÌ").trim().toUpperCase();
  const subjectGradeLine = [
    meta.subject ? `Môn: ${meta.subject}` : "",
    meta.grade ? meta.grade : "",
  ]
    .filter(Boolean)
    .join(" — ");

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 42, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.TOP,
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: schoolLine,
                    font: FONT_NAME,
                    size: 24,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: "ĐỀ CHÍNH THỨC",
                    font: FONT_NAME,
                    size: 24,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `(Đề thi gồm ${variant.totalQuestions} câu — Tổng ${formatScoreVi(variant.totalPoints)} điểm)`,
                    font: FONT_NAME,
                    size: 20,
                    italics: true,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 58, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.TOP,
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: examTitle,
                    font: FONT_NAME,
                    size: 26,
                    bold: true,
                  }),
                ],
              }),
              ...(subjectGradeLine
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { after: 40 },
                      children: [
                        new TextRun({
                          text: subjectGradeLine,
                          font: FONT_NAME,
                          size: 24,
                          bold: true,
                        }),
                      ],
                    }),
                  ]
                : []),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: `Thời gian làm bài: ${meta.durationMinutes || 45} phút`,
                    font: FONT_NAME,
                    size: 22,
                    italics: true,
                  }),
                  new TextRun({
                    text: " (không kể thời gian phát đề)",
                    font: FONT_NAME,
                    size: 22,
                    italics: true,
                  }),
                ],
              }),
              new Table({
                alignment: AlignmentType.CENTER,
                width: { size: 42, type: WidthType.PERCENTAGE },
                borders: BOX_BORDERS,
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({
                        borders: BOX_BORDERS,
                        margins: { top: 40, bottom: 40, left: 80, right: 80 },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new TextRun({
                                text: `Mã đề: ${variant.code}`,
                                font: FONT_NAME,
                                size: 24,
                                bold: true,
                              }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const studentInfoLine = new Paragraph({
    spacing: { before: 140, after: 140 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 6, space: 4, color: "000000" },
    },
    children: [
      new TextRun({
        text: "Họ và tên thí sinh: ",
        font: FONT_NAME,
        size: 24,
        bold: true,
      }),
      new TextRun({
        text: "...............................................................  ",
        font: FONT_NAME,
        size: 24,
      }),
      new TextRun({
        text: "Lớp: ",
        font: FONT_NAME,
        size: 24,
        bold: true,
      }),
      new TextRun({
        text: ".............  ",
        font: FONT_NAME,
        size: 24,
      }),
      new TextRun({
        text: "SBD: ",
        font: FONT_NAME,
        size: 24,
        bold: true,
      }),
      new TextRun({
        text: ".............",
        font: FONT_NAME,
        size: 24,
      }),
    ],
  });

  return [headerTable, studentInfoLine];
}

function buildMultipleChoiceOptionsBlocks(
  mc: MultipleChoiceAnswerData
): Array<Paragraph | Table> {
  const maxLen = Math.max(...mc.options.map((o) => plainMeasureText(o).length));

  const makeOptionParagraph = (idx: number) =>
    new Paragraph({
      spacing: { before: 20, after: 40 },
      children: [
        new TextRun({
          text: `${OPTION_LETTERS[idx]}. `,
          font: FONT_NAME,
          size: BODY_SIZE_HALF_PT,
          bold: true,
        }),
        ...buildFormattedTextRuns(mc.options[idx]),
      ],
    });

  // Phương án ngắn -> 1 hàng 4 cột
  if (maxLen <= 20) {
    return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        layout: TableLayoutType.FIXED,
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: [0, 1, 2, 3].map(
              (idx) =>
                new TableCell({
                  width: { size: 25, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 20, bottom: 20, left: 60, right: 60 },
                  children: [makeOptionParagraph(idx)],
                })
            ),
          }),
        ],
      }),
    ];
  }

  // Phương án trung bình -> 2 hàng 2 cột
  if (maxLen <= 52) {
    return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        layout: TableLayoutType.FIXED,
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: [0, 1].map(
              (idx) =>
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 20, bottom: 20, left: 60, right: 60 },
                  children: [makeOptionParagraph(idx)],
                })
            ),
          }),
          new TableRow({
            children: [2, 3].map(
              (idx) =>
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 20, bottom: 20, left: 60, right: 60 },
                  children: [makeOptionParagraph(idx)],
                })
            ),
          }),
        ],
      }),
    ];
  }

  // Phương án dài -> 4 dòng riêng
  return [0, 1, 2, 3].map(
    (idx) =>
      new Paragraph({
        indent: { left: convertMillimetersToTwip(6) },
        spacing: { before: 20, after: 40 },
        children: [
          new TextRun({
            text: `${OPTION_LETTERS[idx]}. `,
            font: FONT_NAME,
            size: BODY_SIZE_HALF_PT,
            bold: true,
          }),
          ...buildFormattedTextRuns(mc.options[idx]),
        ],
      })
  );
}

function buildSectionBlocks(
  section: ShuffledExamSection,
  standard: StandardType
): Array<Paragraph | Table> {
  const blocks: Array<Paragraph | Table> = [];
  const { heading, instruction } = getSectionHeading(
    section.questionType,
    section.partIndex,
    section.items.length,
    standard
  );

  blocks.push(
    new Paragraph({
      spacing: { before: 140, after: 40 },
      keepNext: true,
      children: [
        new TextRun({
          text: heading,
          font: FONT_NAME,
          size: BODY_SIZE_HALF_PT,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 100 },
      keepNext: true,
      children: [
        new TextRun({
          text: instruction,
          font: FONT_NAME,
          size: 24,
          italics: true,
        }),
      ],
    })
  );

  for (const item of section.items) {
    const q = item.question;
    const pointsSuffix =
      section.questionType === "essay"
        ? ` (${formatScoreVi(q.points)} điểm)`
        : "";
    const image = extractQuestionImage(q.answer_data);

    // Đề bài câu hỏi (hỗ trợ nhiều dòng nếu có \n)
    const contentLines = q.content.split(/\r?\n/);
    contentLines.forEach((line, lineIdx) => {
      blocks.push(
        new Paragraph({
          spacing: {
            before: lineIdx === 0 ? 100 : 20,
            after: lineIdx === contentLines.length - 1 ? 40 : 20,
          },
          keepNext:
            lineIdx === contentLines.length - 1 &&
            (Boolean(image.imageUrl) || section.questionType !== "essay"),
          children:
            lineIdx === 0
              ? [
                  new TextRun({
                    text: `Câu ${item.displayNumber}${pointsSuffix}. `,
                    font: FONT_NAME,
                    size: BODY_SIZE_HALF_PT,
                    bold: true,
                  }),
                  ...buildFormattedTextRuns(line),
                ]
              : buildFormattedTextRuns(line),
        })
      );
    });

    // Hình minh họa (nếu có)
    blocks.push(
      ...buildQuestionImageParagraphs(image.imageUrl, image.imageCaption)
    );

    if (q.question_type === "multiple_choice") {
      const mc = normalizeAnswerData(
        "multiple_choice",
        q.answer_data
      ) as MultipleChoiceAnswerData;
      blocks.push(...buildMultipleChoiceOptionsBlocks(mc));
    } else if (q.question_type === "true_false_4") {
      const tf = normalizeAnswerData(
        "true_false_4",
        q.answer_data
      ) as TrueFalse4AnswerData;
      for (let i = 0; i < 4; i++) {
        blocks.push(
          new Paragraph({
            indent: { left: convertMillimetersToTwip(6) },
            spacing: { before: 20, after: 40 },
            children: [
              new TextRun({
                text: `${STATEMENT_LETTERS[i]}) `,
                font: FONT_NAME,
                size: BODY_SIZE_HALF_PT,
                bold: true,
              }),
              ...buildFormattedTextRuns(tf.statements[i].text),
            ],
          })
        );
      }
    } else if (q.question_type === "short_answer") {
      blocks.push(
        new Paragraph({
          indent: { left: convertMillimetersToTwip(6) },
          spacing: { before: 40, after: 80 },
          children: [
            new TextRun({
              text: "Trả lời: ......................................................",
              font: FONT_NAME,
              size: BODY_SIZE_HALF_PT,
              italics: true,
            }),
          ],
        })
      );
    }
  }

  return blocks;
}

function makeAnswerTableCell(
  text: string,
  options?: {
    bold?: boolean;
    shading?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    widthPct?: number;
  }
): TableCell {
  return new TableCell({
    verticalAlign: VerticalAlign.CENTER,
    borders: {
      top: INNER_BORDER,
      bottom: INNER_BORDER,
      left: INNER_BORDER,
      right: INNER_BORDER,
    },
    shading: options?.shading
      ? { type: ShadingType.CLEAR, fill: options.shading }
      : undefined,
    width: options?.widthPct
      ? { size: options.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    margins: { top: 40, bottom: 40, left: 60, right: 60 },
    children: [
      new Paragraph({
        alignment: options?.align ?? AlignmentType.CENTER,
        children: buildFormattedTextRuns(text, {
          bold: options?.bold,
          size: SMALL_SIZE_HALF_PT,
        }),
      }),
    ],
  });
}

function buildAnswerKeySectionChildren(
  variants: readonly ShuffledExamVariant[],
  meta: ExamDocxExportMeta
): Array<Paragraph | Table> {
  const blocks: Array<Paragraph | Table> = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: "ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM",
          font: FONT_NAME,
          size: 28,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 160 },
      children: [
        new TextRun({
          text: [
            meta.title,
            meta.subject ? `Môn ${meta.subject}` : "",
            meta.grade,
            `(${variants.length} mã đề: ${variants.map((v) => v.code).join(", ")})`,
          ]
            .filter(Boolean)
            .join(" — "),
          font: FONT_NAME,
          size: 22,
          italics: true,
        }),
      ],
    }),
  ];

  const firstVariant = variants[0];
  if (!firstVariant) return blocks;

  // Chia nhóm tối đa 6 mã đề trên 1 bảng ngang để không bao giờ bị tràn khổ A4 dọc
  const CHUNK_SIZE = 6;
  const variantChunks: ShuffledExamVariant[][] = [];
  for (let i = 0; i < variants.length; i += CHUNK_SIZE) {
    variantChunks.push(variants.slice(i, i + CHUNK_SIZE));
  }

  for (const baseSec of firstVariant.sections) {
    const { heading } = getSectionHeading(
      baseSec.questionType,
      baseSec.partIndex,
      baseSec.items.length,
      meta.standard
    );

    blocks.push(
      new Paragraph({
        spacing: { before: 140, after: 80 },
        keepNext: true,
        children: [
          new TextRun({
            text: heading,
            font: FONT_NAME,
            size: BODY_SIZE_HALF_PT,
            bold: true,
          }),
        ],
      })
    );

    if (baseSec.questionType === "essay") {
      // Tự luận: trình bày biểu điểm chi tiết (liệt kê theo mã đầu tiên & ghi chú nếu các mã khác có đảo câu)
      for (const variant of variants) {
        const sec = variant.sections.find(
          (s) => s.questionType === "essay"
        );
        if (!sec) continue;
        if (variants.length > 1) {
          blocks.push(
            new Paragraph({
              spacing: { before: 80, after: 40 },
              keepNext: true,
              children: [
                new TextRun({
                  text: `Mã đề ${variant.code}:`,
                  font: FONT_NAME,
                  size: 24,
                  bold: true,
                }),
              ],
            })
          );
        }
        for (const item of sec.items) {
          const essay = normalizeAnswerData(
            "essay",
            item.question.answer_data
          ) as EssayAnswerData;
          blocks.push(
            new Paragraph({
              spacing: { before: 60, after: 30 },
              children: [
                new TextRun({
                  text: `Câu ${item.displayNumber} (${formatScoreVi(item.question.points)} điểm): `,
                  font: FONT_NAME,
                  size: 24,
                  bold: true,
                }),
                ...buildFormattedTextRuns(
                  essay.rubric || "Giáo viên chấm theo hướng dẫn đáp án.",
                  { size: 24 }
                ),
              ],
            })
          );
          if (meta.includeExplanations && item.question.explanation) {
            blocks.push(
              new Paragraph({
                indent: { left: convertMillimetersToTwip(5) },
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: "Gợi ý giải: ",
                    font: FONT_NAME,
                    size: SMALL_SIZE_HALF_PT,
                    bold: true,
                    italics: true,
                  }),
                  ...buildFormattedTextRuns(item.question.explanation, {
                    size: SMALL_SIZE_HALF_PT,
                    italics: true,
                  }),
                ],
              })
            );
          }
        }
      }
      continue;
    }

    // Các phần trắc nghiệm: Bảng lưới Câu x Mã đề
    const questionCount = baseSec.items.length;
    for (const chunk of variantChunks) {
      const colCount = chunk.length + 1;
      const firstColPct = Math.max(12, Math.min(20, Math.round(100 / colCount)));
      const codeColPct = (100 - firstColPct) / chunk.length;

      const headerRow = new TableRow({
        tableHeader: true,
        children: [
          makeAnswerTableCell("Câu", {
            bold: true,
            shading: "E2E8F0",
            widthPct: firstColPct,
          }),
          ...chunk.map((v) =>
            makeAnswerTableCell(`Mã ${v.code}`, {
              bold: true,
              shading: "E2E8F0",
              widthPct: codeColPct,
            })
          ),
        ],
      });

      const bodyRows = Array.from({ length: questionCount }, (_, idx) => {
        const displayNum = idx + 1;
        return new TableRow({
          children: [
            makeAnswerTableCell(`Câu ${displayNum}`, {
              bold: true,
              widthPct: firstColPct,
            }),
            ...chunk.map((v) => {
              const sec = v.sections.find(
                (s) => s.questionType === baseSec.questionType
              );
              const matched = sec?.items[idx];
              return makeAnswerTableCell(matched?.answerSummary ?? "—", {
                align:
                  baseSec.questionType === "multiple_choice"
                    ? AlignmentType.CENTER
                    : AlignmentType.LEFT,
                widthPct: codeColPct,
              });
            }),
          ],
        });
      });

      blocks.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          layout: TableLayoutType.FIXED,
          borders: GRID_BORDERS,
          rows: [headerRow, ...bodyRows],
        }),
        new Paragraph({ spacing: { after: 100 }, children: [] })
      );
    }

    // Nếu giáo viên chọn kèm lời giải chi tiết cho câu trắc nghiệm
    if (meta.includeExplanations) {
      const itemsWithExp = baseSec.items.filter((it) =>
        Boolean(it.question.explanation?.trim())
      );
      if (itemsWithExp.length > 0) {
        blocks.push(
          new Paragraph({
            spacing: { before: 40, after: 40 },
            children: [
              new TextRun({
                text: `Giải thích nhanh (đối chiếu theo Mã ${firstVariant.code}):`,
                font: FONT_NAME,
                size: SMALL_SIZE_HALF_PT,
                bold: true,
                italics: true,
              }),
            ],
          })
        );
        for (const it of itemsWithExp) {
          blocks.push(
            new Paragraph({
              indent: { left: convertMillimetersToTwip(5) },
              spacing: { after: 30 },
              children: [
                new TextRun({
                  text: `Câu ${it.displayNumber} (${it.answerSummary}): `,
                  font: FONT_NAME,
                  size: SMALL_SIZE_HALF_PT,
                  bold: true,
                }),
                ...buildFormattedTextRuns(it.question.explanation ?? "", {
                  size: SMALL_SIZE_HALF_PT,
                }),
              ],
            })
          );
        }
      }
    }
  }

  return blocks;
}

function buildSectionFooter(codeLabel: string, isPro: boolean): Footer {
  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [
        new TextRun({
          text: `${codeLabel} — Trang `,
          font: FONT_NAME,
          size: FOOTER_SIZE_HALF_PT,
          italics: true,
          color: "475569",
        }),
        new TextRun({
          children: [PageNumber.CURRENT],
          font: FONT_NAME,
          size: FOOTER_SIZE_HALF_PT,
          italics: true,
          color: "475569",
        }),
      ],
    }),
  ];

  if (!isPro) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40 },
        children: [
          new TextRun({
            text: "Tạo miễn phí tại LớpHọcSố (lophocso) — Nâng cấp gói Pro để trộn tới 12 mã đề sạch không watermark",
            font: FONT_NAME,
            size: 16,
            italics: true,
            color: "94A3B8",
          }),
        ],
      })
    );
  }

  return new Footer({ children });
}

/**
 * Tạo file Word `.docx` (Buffer) chứa đầy đủ các mã đề thi chuẩn in A4 Việt Nam
 * kèm Bảng đáp án tổng hợp & Hướng dẫn chấm.
 */
export async function buildExamDocxBuffer(
  variants: readonly ShuffledExamVariant[],
  meta: ExamDocxExportMeta
): Promise<Buffer> {
  const sections: ISectionOptions[] = variants.map((variant) => {
    const children: Array<Paragraph | Table> = [
      ...buildExamHeaderBlocks(variant, meta),
    ];

    for (const sec of variant.sections) {
      children.push(...buildSectionBlocks(sec, meta.standard));
    }

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 220, after: 40 },
        children: [
          new TextRun({
            text: "---------- HẾT ----------",
            font: FONT_NAME,
            size: BODY_SIZE_HALF_PT,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: "(Thí sinh không được sử dụng tài liệu. Cán bộ coi thi không giải thích gì thêm.)",
            font: FONT_NAME,
            size: SMALL_SIZE_HALF_PT,
            italics: true,
          }),
        ],
      })
    );

    return {
      properties: {
        page: {
          size: {
            width: convertMillimetersToTwip(210),
            height: convertMillimetersToTwip(297),
          },
          margin: PAGE_MARGINS,
          pageNumbers: { start: 1 },
        },
      },
      footers: {
        default: buildSectionFooter(`Mã đề ${variant.code}`, meta.isPro),
      },
      children,
    };
  });

  if (meta.includeAnswerKey ?? true) {
    sections.push({
      properties: {
        page: {
          size: {
            width: convertMillimetersToTwip(210),
            height: convertMillimetersToTwip(297),
          },
          margin: PAGE_MARGINS,
          pageNumbers: { start: 1 },
        },
      },
      footers: {
        default: buildSectionFooter("Đáp án & Hướng dẫn chấm", meta.isPro),
      },
      children: buildAnswerKeySectionChildren(variants, meta),
    });
  }

  const doc = new Document({
    creator: meta.teacherName || "LớpHọcSố",
    title: meta.title || "Đề kiểm tra",
    description: "Đề kiểm tra chuẩn CV 7991 / TT 27 tạo bằng LớpHọcSố",
    sections,
  });

  return Packer.toBuffer(doc);
}
