import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTypeScript } from "./load-typescript.mjs";

const { normalizeQuestionRow } = loadTypeScript("src/lib/exams/questions.ts");
const { buildExamVariantCodes, generateExamVariants } = loadTypeScript(
  "src/lib/exams/shuffleExam.ts"
);
const { buildExamDocxBuffer, simplifyLatexExpression } = loadTypeScript(
  "src/lib/exams/exportExamDocx.ts"
);
const { ExamExportModal } = loadTypeScript(
  "src/components/exams/ExamExportModal.tsx"
);

/** Đọc các entry trong file ZIP (.docx) bằng node:zlib thuần để kiểm tra XML và media. */
function readZipEntries(buffer) {
  const entries = new Map();
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) break;
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const name = buffer
      .subarray(offset + 30, offset + 30 + nameLen)
      .toString("utf8");
    const dataStart = offset + 30 + nameLen + extraLen;
    const rawData = buffer.subarray(dataStart, dataStart + compressedSize);
    const content =
      compression === 8 ? zlib.inflateRawSync(rawData) : rawData;
    entries.set(name, content);
    offset = dataStart + compressedSize;
  }
  return entries;
}

const SAMPLE_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

function makeSampleQuestions() {
  return [
    normalizeQuestionRow({
      id: "q-mc-1",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: "Đại số",
      question_type: "multiple_choice",
      cognitive_level: "nhan_biet",
      points: 0.25,
      content: "Giá trị của $\\frac{1}{2} + \\frac{1}{2}$ là:",
      answer_data: {
        options: ["0", "1", "2", "3"],
        correctIndex: 1,
        imageUrl: SAMPLE_PNG,
        imageCaption: "Hình 1: Minh họa phép cộng",
      },
      explanation: "Ta có $\\frac{1}{2} + \\frac{1}{2} = 1$.",
      sort_order: 1,
    }),
    normalizeQuestionRow({
      id: "q-mc-2",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: "Hình học",
      question_type: "multiple_choice",
      cognitive_level: "thong_hieu",
      points: 0.25,
      content: "Tổng ba góc trong một tam giác bằng:",
      answer_data: {
        options: ["$90^\\circ$", "$180^\\circ$", "$270^\\circ$", "$360^\\circ$"],
        correctIndex: 1,
      },
      explanation: "Tổng 3 góc của tam giác luôn bằng $180^\\circ$.",
      sort_order: 2,
    }),
    normalizeQuestionRow({
      id: "q-tf-1",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: "Hình học",
      question_type: "true_false_4",
      cognitive_level: "thong_hieu",
      points: 1,
      content: "Xét hình vuông ABCD cạnh $a$:",
      answer_data: {
        statements: [
          { text: "Bốn cạnh đều bằng nhau", isTrue: true },
          { text: "Hai đường chéo không cắt nhau", isTrue: false },
          { text: "Mỗi góc bằng $90^\\circ$", isTrue: true },
          { text: "Chu vi bằng $2a$", isTrue: false },
        ],
      },
      sort_order: 3,
    }),
    normalizeQuestionRow({
      id: "q-sa-1",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: "Số học",
      question_type: "short_answer",
      cognitive_level: "van_dung",
      points: 0.5,
      content: "Tính $\\sqrt{49} \\cdot 2$:",
      answer_data: {
        answer: "14",
        acceptVariants: ["14,0"],
      },
      sort_order: 4,
    }),
    normalizeQuestionRow({
      id: "q-es-1",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: "Tự luận",
      question_type: "essay",
      cognitive_level: "van_dung",
      points: 2,
      content: "Giải phương trình $x^2 - 4 = 0$.",
      answer_data: {
        rubric: "Biến đổi đúng (1 điểm), tìm đủ $x = 2$ và $x = -2$ (1 điểm).",
      },
      explanation: "Áp dụng hằng đẳng thức $a^2 - b^2 = (a-b)(a+b)$.",
      sort_order: 5,
    }),
  ];
}

test("buildExamVariantCodes sinh dãy mã đề đúng định dạng và giới hạn 1–12", () => {
  assert.deepEqual(buildExamVariantCodes(4, 101), ["101", "102", "103", "104"]);
  assert.deepEqual(buildExamVariantCodes(2, 1), ["01", "02"]);
  assert.equal(buildExamVariantCodes(20, 201).length, 12);
});

test("generateExamVariants đảo câu và đáp án nhưng bảo toàn 100% tính đúng sai và hình ảnh", () => {
  const questions = makeSampleQuestions();
  const variants = generateExamVariants(questions, {
    variantCount: 4,
    startCode: 101,
    shuffleQuestions: true,
    shuffleMcOptions: true,
    shuffleTfStatements: true,
    keepFirstCodeOriginal: true,
    seed: 20261216,
  });

  assert.equal(variants.length, 4);
  assert.deepEqual(
    variants.map((v) => v.code),
    ["101", "102", "103", "104"]
  );

  // Mã đầu tiên giữ nguyên thứ tự gốc
  const v0Mc = variants[0].sections[0].items;
  assert.equal(v0Mc[0].question.id, "q-mc-1");
  assert.equal(v0Mc[0].answerSummary, "B");
  assert.equal(v0Mc[0].question.answer_data.imageUrl, SAMPLE_PNG);

  // Kiểm tra bảo toàn đáp án đúng ở tất cả 4 mã đề
  for (const variant of variants) {
    assert.deepEqual(
      variant.sections.map((s) => s.questionType),
      ["multiple_choice", "true_false_4", "short_answer", "essay"]
    );

    const mcSec = variant.sections[0];
    for (const item of mcSec.items) {
      const correctText =
        item.question.answer_data.options[item.question.answer_data.correctIndex];
      if (item.question.id === "q-mc-1") {
        assert.equal(correctText, "1");
        assert.equal(item.question.answer_data.imageUrl, SAMPLE_PNG);
      } else if (item.question.id === "q-mc-2") {
        assert.equal(correctText, "$180^\\circ$");
      }
    }

    const tfItem = variant.sections[1].items[0];
    const truthMap = new Map(
      tfItem.question.answer_data.statements.map((st) => [st.text, st.isTrue])
    );
    assert.equal(truthMap.get("Bốn cạnh đều bằng nhau"), true);
    assert.equal(truthMap.get("Hai đường chéo không cắt nhau"), false);
    assert.equal(truthMap.get("Mỗi góc bằng $90^\\circ$"), true);
    assert.equal(truthMap.get("Chu vi bằng $2a$"), false);
  }
});

test("simplifyLatexExpression chuyển công thức Toán cơ bản sang ký hiệu chuẩn in Word", () => {
  assert.equal(simplifyLatexExpression("\\frac{1}{2} + \\sqrt{49} \\cdot 2"), "1/2 + √49 · 2");
  assert.equal(simplifyLatexExpression("90^\\circ \\le 180^\\circ"), "90° ≤ 180°");
});

test("buildExamDocxBuffer xuất file Word .docx có nhiều mã đề, hình minh họa, bảng đáp án và phân tách watermark Free/Pro", async () => {
  const questions = makeSampleQuestions();
  const variants = generateExamVariants(questions, {
    variantCount: 2,
    startCode: 101,
    seed: 99,
  });

  const freeBuf = await buildExamDocxBuffer(variants, {
    title: "Kiểm tra giữa kì 1",
    subject: "Toán",
    grade: "Lớp 8",
    schoolName: "THCS Nguyễn Du",
    teacherName: "Cô Lan",
    durationMinutes: 45,
    standard: "cv7991",
    isPro: false,
    includeAnswerKey: true,
    includeExplanations: true,
  });

  // Kiểm tra chữ ký ZIP hợp lệ
  assert.equal(freeBuf.readUInt32LE(0), 0x04034b50);
  const freeEntries = readZipEntries(freeBuf);
  const docXml = freeEntries.get("word/document.xml")?.toString("utf8") ?? "";
  const footerXml = Array.from(freeEntries.entries())
    .filter(([name]) => name.startsWith("word/footer"))
    .map(([, buf]) => buf.toString("utf8"))
    .join("\n");

  assert.ok(docXml.includes("THCS NGUYỄN DU"));
  assert.ok(docXml.includes("Mã đề: 101"));
  assert.ok(docXml.includes("Mã đề: 102"));
  assert.ok(docXml.includes("ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM"));
  assert.ok(docXml.includes("---------- HẾT ----------"));
  assert.ok(docXml.includes("Hình 1: Minh họa phép cộng"));
  // Công thức đã chuyển sạch (không còn chuỗi LaTeX thô)
  assert.ok(!docXml.includes("\\frac"));
  assert.ok(docXml.includes("1/2 + 1/2"));
  // Có ảnh PNG được nhúng thật vào word/media/
  const mediaFiles = Array.from(freeEntries.keys()).filter((name) =>
    name.startsWith("word/media/")
  );
  assert.ok(mediaFiles.length >= 1);
  // Gói Free có dòng watermark ở footer
  assert.ok(footerXml.includes("Tạo miễn phí tại LớpHọcSố"));

  // Gói Pro KHÔNG có watermark
  const proBuf = await buildExamDocxBuffer(variants, {
    title: "Kiểm tra giữa kì 1",
    subject: "Toán",
    grade: "Lớp 8",
    schoolName: "THCS Nguyễn Du",
    durationMinutes: 45,
    standard: "cv7991",
    isPro: true,
    includeAnswerKey: true,
  });
  const proEntries = readZipEntries(proBuf);
  const proFooterXml = Array.from(proEntries.entries())
    .filter(([name]) => name.startsWith("word/footer"))
    .map(([, buf]) => buf.toString("utf8"))
    .join("\n");
  assert.ok(!proFooterXml.includes("Tạo miễn phí tại LớpHọcSố"));
});

test("ExamExportModal hiển thị giới hạn Free (tối đa 2 mã) và mở khóa Pro (tới 12 mã)", () => {
  const freeHtml = renderToStaticMarkup(
    React.createElement(ExamExportModal, {
      examId: "ex-1",
      examTitle: "Đề Toán 8",
      totalQuestions: 15,
      targetQuestions: 21,
      isPro: false,
      maxExamVariants: 2,
      onClose() {},
    })
  );
  assert.ok(freeHtml.includes("Trộn mã đề &amp; Tải file Word Đề thi"));
  assert.ok(freeHtml.includes("Gói Miễn phí: tối đa 2 mã đề"));
  assert.ok(freeHtml.includes("Mã 101"));
  assert.ok(freeHtml.includes("Mã 102"));
  assert.ok(freeHtml.includes("Pro"));

  const proHtml = renderToStaticMarkup(
    React.createElement(ExamExportModal, {
      examId: "ex-1",
      examTitle: "Đề Toán 8",
      totalQuestions: 21,
      targetQuestions: 21,
      isPro: true,
      maxExamVariants: 12,
      onClose() {},
    })
  );
  assert.ok(proHtml.includes("mở tối đa 12 mã đề sạch"));
  assert.ok(proHtml.includes("Mã 104"));
});

