import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import JSZip from "jszip";
import { loadTypeScript } from "./load-typescript.mjs";

const matrix = loadTypeScript("src/lib/exams/matrix.ts");
const { matrixFields } = loadTypeScript("src/lib/exams/matrixFields.ts");
const { validateMatrix } = loadTypeScript("src/lib/exams/matrixValidation.ts");
const { CognitiveLevelSelect } = loadTypeScript("src/components/exams/CognitiveLevelSelect.tsx");
const { MatrixQuestionDetails } = loadTypeScript("src/components/exams/MatrixQuestionDetails.tsx");
const { MatrixSpecification } = loadTypeScript("src/components/exams/MatrixSpecification.tsx");
const { buildMatrixDocxBlob } = loadTypeScript("src/lib/exams/exportMatrixDocx.ts");

function elements(element, predicate) {
  if (!React.isValidElement(element)) return [];
  return [
    ...(predicate(element) ? [element] : []),
    ...React.Children.toArray(element.props.children).flatMap((child) => elements(child, predicate)),
  ];
}

test("Menu mức độ có nhãn quen thuộc nhưng vẫn giữ nguyên khóa và nhãn bảng CV7991/TT27", () => {
  assert.deepEqual(matrix.getCognitiveSelectLabels("cv7991"), {
    nhan_biet: "Biết (Nhận biết)", thong_hieu: "Hiểu (Thông hiểu)", van_dung: "Vận dụng",
  });
  assert.deepEqual(Object.values(matrix.getCognitiveLabels("cv7991")).map((level) => level.short), ["Biết", "Hiểu", "Vận dụng"]);
  assert.deepEqual(Object.values(matrix.getCognitiveLabels("tt27")).map((level) => level.short), ["Mức 1", "Mức 2", "Mức 3"]);
  assert.deepEqual(Object.values(matrix.getCognitiveSelectLabels("tt27")), ["Mức 1 — Nhận biết", "Mức 2 — Kết nối", "Mức 3 — Vận dụng"]);
  assert.deepEqual(matrix.COGNITIVE_LEVELS, ["nhan_biet", "thong_hieu", "van_dung"]);
});

test("Từng mức trong select có mô tả tại chỗ, tooltip và label trợ năng gắn đúng ngữ cảnh", () => {
  for (const standard of ["cv7991", "tt27"]) {
    for (const value of matrix.COGNITIVE_LEVELS) {
      let nextValue;
      const props = { id: "level-test", standard, value, context: "câu 1, nhận định a", onChange(level) { nextValue = level; } };
      const tree = CognitiveLevelSelect(props);
      const select = elements(tree, (e) => e.type === "select")[0];
      assert.equal(select.props.id, "level-test");
      assert.equal(select.props["aria-describedby"], "level-test-hint");
      assert.ok(select.props["aria-label"].includes("Mức độ nhận thức"));
      assert.equal(select.props.title, matrix.getCognitiveDescriptions(standard)[value]);
      assert.deepEqual(elements(select, (e) => e.type === "option").map((option) => option.props.value), [...matrix.COGNITIVE_LEVELS]);
      select.props.onChange({ target: { value: "van_dung" } });
      assert.equal(nextValue, "van_dung");
      const html = renderToStaticMarkup(React.createElement(CognitiveLevelSelect, props));
      assert.ok(html.includes('for="level-test"'));
      assert.ok(html.includes('id="level-test-hint"'));
      assert.ok(html.includes(matrix.getCognitiveDescriptions(standard)[value]));
    }
  }
});

test("Đúng/Sai dùng Nhận định, tự luận dùng Phần trả lời và không nhầm mức độ với đáp án", () => {
  const config = matrix.createPresetMatrix("cv7991");
  const essay = matrix.getQuestionPlans(config.topics[0], "essay", config)[0];
  essay.parts = [{ id: "essay-a", label: "a", level: "nhan_biet", points: 1 }];
  const before = JSON.stringify(config);
  const html = renderToStaticMarkup(React.createElement(MatrixQuestionDetails, { config, onChange() {} }));
  for (const label of ["Đúng / Sai (4 nhận định)", "Nhận định a", "Ký hiệu phần trả lời", "Điểm phần trả lời", "Chọn mức độ nhận thức để làm gì?", "không phải ô chọn đáp án Đúng/Sai", "không chỉ là xếp câu dễ", "chưa nhập nội dung câu hỏi hoặc đáp án"]) assert.ok(html.includes(label), label);
  assert.ok(!html.includes(">Ý a<"));
  assert.ok(!html.includes("Mệnh đề"));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size);
  assert.equal(JSON.stringify(config), before);
  assert.equal(matrix.getQuestionPartLabel("true_false_4"), "Nhận định");
  assert.equal(matrix.getQuestionPartLabel("essay"), "Phần trả lời");
});

test("Đổi mức nhận định qua component chỉ sửa level được chọn, không đổi điểm hoặc định dạng JSON", () => {
  let config = matrix.createPresetMatrix("cv7991");
  const before = structuredClone(config);
  const id = matrixFields.partLevel(0, "true_false_4", 0, 0);
  const tree = MatrixQuestionDetails({ config, onChange(next) { config = next; } });
  const selector = elements(tree, (element) => element.type === CognitiveLevelSelect && element.props.id === id)[0];
  assert.ok(selector);
  selector.props.onChange("van_dung");
  const expected = structuredClone(before);
  expected.topics[0].questionPlans.true_false_4[0].parts[0].level = "van_dung";
  assert.deepEqual(config, expected);
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 10);
  assert.equal(matrix.calculateMatrixSummary(config).totalQuestions, 21);
  assert.equal(matrix.calculateMatrixSummary(config).totalItems, 27);
  assert.deepEqual(matrix.normalizeLoadedMatrix(JSON.parse(JSON.stringify(config))), config);
});

test("Cảnh báo và tổng điểm dùng đúng từ nhận định/phần trả lời, giữ nguyên đích điều hướng", () => {
  const config = matrix.createPresetMatrix("cv7991");
  const tf = matrix.getQuestionPlans(config.topics[0], "true_false_4", config)[0];
  tf.parts[0].points = 0;
  const essay = matrix.getQuestionPlans(config.topics[0], "essay", config)[0];
  essay.parts = [{ id: "a", label: "a", level: "nhan_biet", points: 0 }];
  config.trueFalseScoring = "per_statement";
  const validation = validateMatrix(config, { title: "Test", subject: "Toán", grade: "Lớp 8", durationMinutes: 45 });
  for (const [type, term] of [["true_false_4", "nhận định"], ["essay", "phần trả lời"]]) {
    const pointIssue = validation.issues.find((issue) => issue.target.fieldId === matrixFields.partPoints(0, type, 0, 0));
    assert.ok(pointIssue.message.includes(term));
    assert.ok(pointIssue.location.includes(matrix.getQuestionPartLabel(type)));
    const sumIssue = validation.issues.find((issue) => issue.target.fieldId === matrixFields.partsTotal(0, type, 0));
    assert.ok(sumIssue.message.includes(`tổng điểm các ${term}`));
  }
  const specHtml = renderToStaticMarkup(React.createElement(MatrixSpecification, { config, onChange() {} }));
  assert.ok(specHtml.includes("nhận định"));
  assert.ok(specHtml.includes("câu/phần trả lời"));
});

test("Word đồng bộ thuật ngữ mới khi bật bảng chi tiết câu và giữ bảng sạch, không đổi tổng câu/điểm", async () => {
  const config = matrix.createPresetMatrix("cv7991");
  config.documentProfile = {
    version: 1,
    name: "Đầy đủ",
    orientation: "landscape",
    labels: {
      documentTitle: "MA TRẬN VÀ BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ",
      matrixTitle: "I. KHUNG MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ",
      specificationTitle: "II. BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ",
      topic: "Chủ đề/Chương",
      content: "Nội dung/đơn vị kiến thức",
      requirement: "Yêu cầu cần đạt",
      allocation: "Số câu hỏi ở các mức độ đánh giá",
    },
    sections: { specification: true, questionDetails: true, guidance: true, signatures: true, competency: true },
    signatureLabels: ["DUYỆT CỦA BAN GIÁM HIỆU", "TỔ TRƯỞNG CHUYÊN MÔN", "NGƯỜI RA ĐỀ"],
  };
  const essay = matrix.getQuestionPlans(config.topics[0], "essay", config)[0];
  essay.parts = [{ id: "a", label: "a", level: "nhan_biet", points: 1 }];
  const before = JSON.stringify(config);
  const blob = await buildMatrixDocxBlob(config, { title: "Test", subject: "Toán", grade: "Lớp 8", durationMinutes: 45, isPro: true, draft: true });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  for (const text of ["Nhận định a:", "Phần trả lời a:", "Mức độ nhận thức / Biểu điểm thành phần", "KHUNG MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ"]) assert.ok(xml.includes(text), text);
  assert.ok(!xml.includes("Ý a:"));
  assert.ok(!xml.includes("Cần bổ sung:"));
  assert.ok(!xml.includes("Chú thích (Phụ lục 1"));
  assert.equal(JSON.stringify(config), before);
});