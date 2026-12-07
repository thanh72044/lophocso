import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import JSZip from "jszip";
import { loadTypeScript } from "./load-typescript.mjs";

const matrix = loadTypeScript("src/lib/exams/matrix.ts");
const { validateMatrix } = loadTypeScript("src/lib/exams/matrixValidation.ts");
const { matrixFields, focusMatrixField } = loadTypeScript("src/lib/exams/matrixFields.ts");
const { MatrixSettings } = loadTypeScript("src/components/exams/MatrixSettings.tsx");
const { MatrixSpecification } = loadTypeScript("src/components/exams/MatrixSpecification.tsx");
const { MatrixQuestionDetails } = loadTypeScript("src/components/exams/MatrixQuestionDetails.tsx");
const { MatrixValidationSummary } = loadTypeScript("src/components/exams/MatrixValidationSummary.tsx");
const { MatrixFieldError, matrixFieldProps } = loadTypeScript("src/components/exams/MatrixFieldFeedback.tsx");
const meta = { title: "Kiểm tra cuối kỳ", subject: "Toán", grade: "Lớp 8", durationMinutes: 90 };

function complete(standard = "cv7991") {
  const config = matrix.createPresetMatrix(standard);
  config.guidanceReference = "Căn cứ kiểm thử";
  config.assessmentPeriod = "endterm_1";
  config.trueFalseScoring = "per_statement";
  config.topics.forEach((row) => {
    row.content = "Nội dung đánh giá";
    row.requirements = { nhan_biet: "Biết", thong_hieu: "Hiểu", van_dung: "Vận dụng" };
  });
  return config;
}

function elements(element, predicate) {
  if (!React.isValidElement(element)) return [];
  return [
    ...(predicate(element) ? [element] : []),
    ...React.Children.toArray(element.props.children).flatMap((child) => elements(child, predicate)),
  ];
}

function byId(tree, id) { return elements(tree, (element) => element.props.id === id)[0]; }
function render(component, props) { return renderToStaticMarkup(React.createElement(component, props)); }

test("Cảnh báo có mã duy nhất, tên chủ đề, vị trí và đích chính xác theo từng mức", () => {
  const config = matrix.createPresetMatrix("cv7991");
  const result = validateMatrix(config, meta);
  assert.deepEqual(result.errors, result.issues.map((issue) => issue.message));
  assert.equal(new Set(result.issues.map((issue) => issue.id)).size, result.issues.length);
  for (const issue of result.issues) {
    assert.ok(issue.hint.length > 10);
    assert.ok(issue.location.includes("→"));
    assert.ok(issue.target.fieldId);
  }
  const issue = result.issues.find((issue) => issue.target.fieldId === matrixFields.requirement(0, "nhan_biet"));
  assert.equal(issue.target.tab, "spec");
  assert.ok(issue.location.includes(config.topics[0].topic));
  assert.ok(issue.location.includes("Biết"));
  const ids = result.issues.map((issue) => issue.target.fieldId);
  for (const expected of [matrixFields.period, matrixFields.guidance, matrixFields.trueFalseScoring, matrixFields.content(0)]) assert.ok(ids.includes(expected));
});

test("Bấm cảnh báo hoặc bổ sung đầu tiên truyền đúng đích, hỗ trợ nút bàn phím và gợi ý hover", () => {
  const config = matrix.createPresetMatrix("cv7991");
  const validation = validateMatrix(config, meta);
  let selected;
  const tree = MatrixValidationSummary({ validation, onNavigate: (issue) => { selected = issue; } });
  const buttons = elements(tree, (element) => element.type === "button");
  assert.equal(buttons.length, validation.issues.length + 1);
  buttons[0].props.onClick();
  assert.equal(selected, validation.issues[0]);
  buttons.slice(1).forEach((button, index) => {
    assert.equal(button.props.type, "button");
    assert.ok(button.props.title.includes(validation.issues[index].location));
    button.props.onClick();
    assert.equal(selected.target.fieldId, validation.issues[index].target.fieldId);
  });
  const html = render(MatrixValidationSummary, { validation, onNavigate() {} });
  assert.ok(html.includes("Vị trí:"));
  assert.ok(html.includes("Lưu ý tham khảo"));
  assert.ok(html.includes('role="status"'));
  assert.equal(tree.type, "details");
  assert.equal(tree.props.open, undefined);
  assert.ok(!/text-red-|bg-amber-|border-amber-/.test(html));
});

test("Ô thiếu giữ mô tả trợ năng nhưng không có cảnh báo đỏ hoặc hướng dẫn dài nhìn thấy", () => {
  const config = matrix.createPresetMatrix("cv7991");
  let validation = validateMatrix(config, meta);
  const id = matrixFields.requirement(0, "nhan_biet");
  let tree = MatrixSpecification({ config, issues: validation.issues, onChange() {} });
  const field = byId(tree, id);
  assert.equal(field.type, "textarea");
  assert.equal(field.props["aria-invalid"], true);
  assert.equal(field.props["aria-describedby"], `${id}-error`);
  assert.ok(field.props.title.includes("Biết"));
  let html = render(MatrixSpecification, { config, issues: validation.issues, onChange() {} });
  assert.ok(html.includes(`id="${id}-error"`));
  assert.ok(!/text-red-|bg-red-|border-red-/.test(html));
  assert.match(html, new RegExp(`id="${id}-error" class="sr-only"`));
  assert.ok(field.props.placeholder.includes("Nhận biết"));
  config.topics[0].requirements.nhan_biet = "Yêu cầu cần đạt đã bổ sung";
  validation = validateMatrix(config, meta);
  assert.ok(!validation.issues.some((issue) => issue.target.fieldId === id));
  tree = MatrixSpecification({ config, issues: validation.issues, onChange() {} });
  assert.equal(byId(tree, id).props["aria-invalid"], undefined);
  html = render(MatrixSpecification, { config, issues: validation.issues, onChange() {} });
  assert.ok(!html.includes(`id="${id}-error"`));
});

test("Căn cứ, thời điểm, cách chấm và mục tiêu tỷ lệ đều có đích tương ứng trong giao diện", () => {
  const config = matrix.createPresetMatrix("cv7991");
  config.targetLevelPercents.van_dung = 20;
  const validation = validateMatrix(config, meta);
  const tree = MatrixSettings({ config, issues: validation.issues, onChange() {} });
  for (const id of [matrixFields.period, matrixFields.guidance, matrixFields.trueFalseScoring, matrixFields.targets]) {
    const field = byId(tree, id);
    assert.ok(field, id);
    assert.equal(field.props["aria-invalid"], true);
  }
  for (const level of matrix.COGNITIVE_LEVELS) assert.equal(byId(tree, matrixFields.targetPercent(level)).props["aria-invalid"], true);
});

test("Lỗi điểm/nhãn/tổng ý dẫn tới đúng câu, đúng ý và liên kết cả các điểm liên quan", () => {
  const config = complete();
  const plan = matrix.getQuestionPlans(config.topics[0], "essay", config)[0];
  plan.parts = [
    { id: "part-a", label: "a", level: "nhan_biet", points: 0 },
    { id: "part-b", label: "", level: "van_dung", points: 0.5 },
  ];
  const validation = validateMatrix(config, meta);
  const expected = [matrixFields.partPoints(0, "essay", 0, 0), matrixFields.partLabel(0, "essay", 0, 1), matrixFields.partsTotal(0, "essay", 0)];
  const tree = MatrixQuestionDetails({ config, issues: validation.issues, onChange() {} });
  const html = render(MatrixQuestionDetails, { config, issues: validation.issues, onChange() {} });
  for (const id of expected) {
    const issue = validation.issues.find((issue) => issue.target.fieldId === id);
    assert.ok(issue, id);
    assert.ok(issue.location.includes("Câu 1"));
    assert.ok(byId(tree, id));
    assert.ok(html.includes(`id="${id}-error"`));
  }
  assert.equal(byId(tree, matrixFields.questionPoints(0, "essay", 0)).props["aria-invalid"], true);
  assert.equal(byId(tree, matrixFields.partPoints(0, "essay", 0, 1)).props["aria-invalid"], true);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test("Câu Đúng/Sai thiếu ý, tên trống và JSON có mã trùng vẫn có đích để khắc phục", () => {
  const config = complete();
  const tf = matrix.getQuestionPlans(config.topics[0], "true_false_4", config)[0];
  tf.parts.pop();
  config.topics[0].topic = "";
  config.topics[1].id = config.topics[0].id;
  const validation = validateMatrix(config, meta);
  assert.ok(validation.issues.some((issue) => issue.target.fieldId === matrixFields.topicName(0) && issue.target.tab === "matrix"));
  assert.ok(validation.issues.some((issue) => issue.target.fieldId === matrixFields.topicName(1)));
  const issue = validation.issues.find((issue) => issue.message.includes("đúng 4 nhận định"));
  assert.equal(issue.target.fieldId, matrixFields.question(0, "true_false_4", 0));
  const tree = MatrixQuestionDetails({ config, issues: validation.issues, onChange() {} });
  assert.ok(byId(tree, issue.target.fieldId));
  assert.ok(issue.hint.includes("thêm lại"));
});

test("Tiểu học dùng đúng Mức 1–2–3 trong vị trí cảnh báo; JSON không lưu metadata giao diện", () => {
  const config = matrix.createPresetMatrix("tt27");
  const before = JSON.stringify(config);
  const validation = validateMatrix(config, { ...meta, grade: "Lớp 4" });
  assert.equal(JSON.stringify(config), before);
  for (const level of matrix.COGNITIVE_LEVELS) {
    const issue = validation.issues.find((issue) => issue.target.fieldId === matrixFields.requirement(0, level));
    if (issue) assert.ok(issue.location.includes(matrix.getCognitiveLabels("tt27")[level].full));
  }
  assert.ok(!before.includes("fieldId"));
});

test("Cuộn/focus mở mọi details cha theo thứ tự và xử lý đích không còn tồn tại an toàn", () => {
  const calls = [];
  const outer = { tagName: "DETAILS", parentElement: null, setAttribute(name) { calls.push(`outer-${name}`); } };
  const inner = { tagName: "DETAILS", parentElement: outer, setAttribute(name) { calls.push(`inner-${name}`); } };
  const field = { parentElement: inner, scrollIntoView(options) { calls.push("scroll"); assert.equal(options.block, "center"); assert.equal(options.inline, "center"); }, focus(options) { calls.push("focus"); assert.equal(options.preventScroll, true); } };
  assert.equal(focusMatrixField("field", { getElementById: () => field }), true);
  assert.deepEqual(calls, ["inner-open", "outer-open", "scroll", "focus"]);
  assert.equal(focusMatrixField("removed", { getElementById: () => null }), false);
});

test("Hướng dẫn sửa vẫn có trong Word nháp mà không làm thay đổi luồng xuất", async () => {
  const { buildMatrixDocxBlob } = loadTypeScript("src/lib/exams/exportMatrixDocx.ts");
  const config = matrix.createPresetMatrix("cv7991");
  const blob = await buildMatrixDocxBlob(config, { ...meta, isPro: true, draft: true });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  const documentText = xml.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&apos;", "'");
  assert.ok(documentText.includes(config.topics[0].topic));
  assert.ok(xml.includes("thiếu yêu cầu cần đạt"));
  assert.ok(xml.includes("Vị trí: Bản đặc tả"));
  assert.ok(xml.includes("Yêu cầu cần đạt → Biết"));
  assert.ok(xml.includes("BẢN NHÁP"));
});

test("Các đích thuộc bảng ma trận/metadata có liên kết trong component cha", () => {
  const source = fs.readFileSync(new URL("../src/components/exams/MatrixBuilder.tsx", import.meta.url), "utf8");
  for (const key of ["title", "subject", "grade", "duration", "questionTypes", "table", "topicName(idx)", "count(idx, qType, level)", "unitPoints(qType)", "addTopic"]) assert.ok(source.includes(`matrixFields.${key}`), key);
  assert.ok(source.includes("if (issue.target.tab) setActiveTab(issue.target.tab)"));
  assert.ok(source.includes("focusMatrixField(navigationTarget.fieldId)"));
  assert.equal(MatrixFieldError({ issues: [], fieldId: "no-error" }), null);
  assert.equal(matrixFieldProps([], "no-error")["aria-describedby"], undefined);
});