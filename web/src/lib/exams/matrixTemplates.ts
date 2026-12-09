import {
  ASSESSMENT_PERIOD_LABELS, COGNITIVE_LEVELS, QUESTION_TYPES,
  createPresetMatrix, createTopicRow, getQuestionPlans, setQuestionPlans,
  type AssessmentPeriod, type ExamMatrixConfig, type StandardType,
} from "./matrix";
import { getGradeNumber, getStandardForGrade } from "./assessmentRules";
import { createDocumentProfile } from "./documentProfile";

export interface MatrixDraft {
  title: string;
  subject: string;
  grade: string;
  durationMinutes: number;
  matrix: ExamMatrixConfig;
}

export interface MatrixTemplate {
  id: string;
  name: string;
  stage: string;
  grade: string;
  subject: string;
  durationMinutes: number;
  description: string;
  topics: { topic: string; content: string; requirements: [string, string, string] }[];
}

// Nội dung minh họa để thử luồng, KHÔNG phải thư viện chuyên môn đã thẩm định.
export const MATRIX_TEMPLATES: readonly MatrixTemplate[] = [
  {
    id: "primary-math-4", name: "Toán 4 — Số và giải toán", stage: "Tiểu học", grade: "Lớp 4", subject: "Toán", durationMinutes: 40,
    description: "Mức 1–2–3 · Nhiều lựa chọn, trả lời ngắn, tự luận · Không ép tỷ lệ chung.",
    topics: [
      { topic: "Số và phép tính", content: "Số tự nhiên nhiều chữ số; các phép tính với số tự nhiên trong phạm vi đã học.", requirements: [
        "Đọc, viết, xác định giá trị theo hàng và so sánh các số tự nhiên trong phạm vi đã học.",
        "Thực hiện phép tính với số tự nhiên; giải thích hoặc lựa chọn cách tính phù hợp trong bài toán tương tự đã học.",
        "Vận dụng các phép tính để giải quyết một vấn đề mới phù hợp nội dung đã học.",
      ] },
      { topic: "Đại lượng và giải toán", content: "Đơn vị đo đã học; bài toán có lời văn gắn với số tự nhiên và đại lượng.", requirements: [
        "Nhận biết đơn vị đo, đọc số đo và thực hiện đổi đơn vị trực tiếp trong phạm vi đã học.",
        "Kết nối dữ kiện, lựa chọn phép tính để giải bài toán có lời văn có nội dung tương tự bài đã học.",
        "Vận dụng kiến thức về phép tính và đại lượng để giải quyết tình huống mới; giải thích kết quả phù hợp thực tế.",
      ] },
    ],
  },
  {
    id: "secondary-math-8", name: "Toán 8 — Đại số và tứ giác", stage: "THCS", grade: "Lớp 8", subject: "Toán", durationMinutes: 90,
    description: "Biết–Hiểu–Vận dụng · Bốn dạng câu · Cấu trúc minh họa, đối chiếu hướng dẫn THCS tại địa phương.",
    topics: [
      { topic: "Đa thức nhiều biến", content: "Đơn thức, đa thức nhiều biến; phép cộng, trừ, nhân đa thức.", requirements: [
        "Nhận biết đơn thức, đa thức nhiều biến và các hạng tử đồng dạng.",
        "Thực hiện phép cộng, trừ, nhân đa thức và giải thích bước thu gọn trong trường hợp quen thuộc.",
        "Vận dụng phép tính đa thức để biểu diễn và giải quyết vấn đề có dữ kiện mới.",
      ] },
      { topic: "Hằng đẳng thức đáng nhớ", content: "Nhận dạng, khai triển, biến đổi biểu thức bằng các hằng đẳng thức đã học.", requirements: [
        "Nhận biết dạng của các hằng đẳng thức đã học.",
        "Giải thích sự tương đương của các biểu thức bằng hằng đẳng thức phù hợp.",
        "Vận dụng hằng đẳng thức để biến đổi biểu thức hoặc giải quyết bài toán có điều kiện mới.",
      ] },
      { topic: "Tứ giác", content: "Tính chất, dấu hiệu nhận biết các tứ giác đặc biệt trong phạm vi đã dạy.", requirements: [
        "Nhận biết các yếu tố và tính chất của tứ giác đặc biệt đã học.",
        "Giải thích quan hệ hình học bằng tính chất hoặc dấu hiệu nhận biết đã học.",
        "Kết hợp tính chất và dấu hiệu nhận biết để lập luận, giải quyết bài toán hình học mới phù hợp phạm vi đã dạy.",
      ] },
    ],
  },
  {
    id: "high-math-10", name: "Toán 10 — Tập hợp và hàm số", stage: "THPT", grade: "Lớp 10", subject: "Toán", durationMinutes: 90,
    description: "Tham khảo phụ lục CV7991 · 3–2–2–3 điểm · Mức độ 40–30–30, cho phép chỉnh.",
    topics: [
      { topic: "Mệnh đề và tập hợp", content: "Mệnh đề; tập hợp và các phép toán trên tập hợp.", requirements: [
        "Nhận biết mệnh đề, tập hợp, phần tử và ký hiệu các phép toán trên tập hợp.",
        "Giải thích quan hệ giữa các tập hợp và thực hiện phép giao, hợp, hiệu trong trường hợp quen thuộc.",
        "Vận dụng ngôn ngữ tập hợp để biểu diễn và giải quyết vấn đề có dữ kiện mới.",
      ] },
      { topic: "Bất phương trình hai ẩn", content: "Bất phương trình, hệ bất phương trình bậc nhất hai ẩn và miền nghiệm.", requirements: [
        "Nhận biết bất phương trình bậc nhất hai ẩn và kiểm tra một cặp số có là nghiệm.",
        "Giải thích cách biểu diễn miền nghiệm của bất phương trình hoặc hệ bất phương trình bậc nhất hai ẩn.",
        "Thiết lập và sử dụng hệ bất phương trình bậc nhất hai ẩn để giải quyết một tình huống thực tế phù hợp.",
      ] },
      { topic: "Hàm số và đồ thị", content: "Hàm số; đồ thị và tính chất của hàm số trong phạm vi đã học.", requirements: [
        "Nhận biết hàm số, tập xác định và thông tin trực tiếp trên đồ thị.",
        "Giải thích mối liên hệ giữa biểu thức, bảng giá trị và đồ thị hàm số đã học.",
        "Sử dụng hàm số, đồ thị để mô hình hóa và giải quyết tình huống mới trong phạm vi đã dạy.",
      ] },
    ],
  },
];

export function getDefaultGuidance(grade: string): string {
  return getStandardForGrade(grade) === "tt27"
    ? "Thông tư 27/2020/TT-BGDĐT (Điều 7), sửa đổi, bổ sung bởi Thông tư 89/2026/TT-BGDĐT; Chương trình GDPT và kế hoạch giáo dục đang áp dụng."
    : "Thông tư 22/2021/TT-BGDĐT (Điều 7), sửa đổi, bổ sung bởi Thông tư 89/2026/TT-BGDĐT; tham khảo Công văn 7991/BGDĐT-GDTrH ngày 17/12/2024, đối chiếu hướng dẫn của Sở/đơn vị. Điều chỉnh theo Chương trình GDPT và kế hoạch giáo dục đang áp dụng.";
}

/** Khung có sẵn, để trống nội dung chuyên môn cho mọi môn; phân bổ chỉ là gợi ý. */
export function createFormDraft(standard: StandardType): MatrixDraft {
  const matrix = createPresetMatrix(standard);
  matrix.topics = matrix.topics.map((row) => ({ ...row, topic: "", content: "", requirement: "" }));
  matrix.guidanceReference = getDefaultGuidance(standard === "tt27" ? "Lớp 1" : "Lớp 6");
  matrix.documentProfile = createDocumentProfile(standard);
  return { title: "Đề kiểm tra", subject: "", grade: "", durationMinutes: 45, matrix };
}

export function createTemplateDraft(id: string): MatrixDraft {
  const template = MATRIX_TEMPLATES.find((item) => item.id === id);
  if (!template) throw new Error("Không tìm thấy mẫu tham khảo.");
  const matrix = createPresetMatrix(getStandardForGrade(template.grade));
  matrix.topics = matrix.topics.map((row, index) => {
    const content = template.topics[index];
    return { ...row, topic: content.topic, content: content.content, requirement: "", requirements: {
      nhan_biet: content.requirements[0], thong_hieu: content.requirements[1], van_dung: content.requirements[2],
    } };
  });
  matrix.assessmentPeriod = "endterm_1";
  matrix.documentProfile = createDocumentProfile(matrix.standard);
  matrix.guidanceReference = getDefaultGuidance(template.grade);
  matrix.starterTemplate = { id: template.id, name: template.name, contentReviewed: false };
  return { title: `Kiểm tra ${ASSESSMENT_PERIOD_LABELS.endterm_1.toLocaleLowerCase("vi-VN")} — ${template.subject} ${template.grade}`,
    subject: template.subject, grade: template.grade, durationMinutes: template.durationMinutes, matrix };
}

/** Giữ nguyên tổng câu/điểm của cấu trúc, chia luân phiên theo phạm vi giáo viên nhập. Không tự bịa YCCD. */
export function createStructureDraft(input: { grade: string; subject: string; period: AssessmentPeriod; durationMinutes: number; scope: string }): MatrixDraft {
  if (getGradeNumber(input.grade) < 1 || getGradeNumber(input.grade) > 12 || !input.subject.trim() || !input.period || !Number.isInteger(input.durationMinutes) || input.durationMinutes < 5 || input.durationMinutes > 180) throw new Error("Chọn môn, khối 1–12, thời điểm và thời gian nguyên từ 5 đến 180 phút. Thời lượng thực tế cần đối chiếu quy định theo môn.");
  const names = input.scope.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!names.length || names.length > 12) throw new Error("Nhập từ 1 đến 12 nội dung, mỗi nội dung một dòng.");
  const config = createPresetMatrix(getStandardForGrade(input.grade));
  let topics = names.map((name, index) => ({ ...createTopicRow(`topic-${index + 1}`, name), content: name }));
  for (const type of QUESTION_TYPES) {
    if (type === "essay" || type === "true_false_4") {
      const plans = config.topics.flatMap((row) => getQuestionPlans(row, type, config));
      topics = topics.map((row, rowIndex) => setQuestionPlans(row, type, plans.filter((_, index) => index % topics.length === rowIndex).map((plan, index) => {
        const id = `${row.id}-${type}-${index + 1}`;
        return { ...plan, id, parts: plan.parts.map((part) => ({ ...part, id: `${id}-${part.label}` })) };
      })));
    } else {
      let cursor = 0;
      for (const level of COGNITIVE_LEVELS) {
        const count = config.topics.reduce((sum, row) => sum + row.counts[type][level], 0);
        for (let index = 0; index < count; index++) topics[cursor++ % topics.length].counts[type][level]++;
      }
    }
  }
  return {
    title: `Kiểm tra ${ASSESSMENT_PERIOD_LABELS[input.period].toLocaleLowerCase("vi-VN")} — ${input.subject} ${input.grade}`,
    subject: input.subject, grade: input.grade, durationMinutes: input.durationMinutes,
    matrix: { ...config, topics, assessmentPeriod: input.period, guidanceReference: getDefaultGuidance(input.grade),
      starterTemplate: { id: "structure", name: "Cấu trúc tham khảo theo phạm vi tự nhập", contentReviewed: false } },
  };
}

export function copyMatrixDraft(source: MatrixDraft): MatrixDraft {
  const matrix = structuredClone(source.matrix);
  matrix.reviewStatus = "draft";
  matrix.starterTemplate = { id: "copy", name: `Bản sao từ ${source.title}`, contentReviewed: false };
  return { ...source, title: `${source.title} (bản sao)`, matrix };
}