import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTypeScript } from "./load-typescript.mjs";
const matrix = loadTypeScript("src/lib/exams/matrix.ts");
const { validateMatrix } = loadTypeScript("src/lib/exams/matrixValidation.ts");
const { scoreTrueFalse4 } = loadTypeScript("src/lib/exams/scoring.ts");

const meta = { title: "Kiểm tra cuối kỳ I", subject: "Toán", grade: "Lớp 8", durationMinutes: 90 };
function complete(standard = "cv7991") {
  const config = matrix.createPresetMatrix(standard);
  config.assessmentPeriod = "endterm_1";
  config.guidanceReference = "Hướng dẫn kiểm tra của đơn vị — dữ liệu kiểm thử";
  config.trueFalseScoring = "per_statement";
  for (const row of config.topics) {
    row.content = "Nội dung đánh giá";
    row.requirements = { nhan_biet: "Yêu cầu mức Biết", thong_hieu: "Yêu cầu mức Hiểu", van_dung: "Yêu cầu mức Vận dụng" };
  }
  return config;
}

test("Mẫu THCS/THPT đủ 10 điểm, khớp tỷ lệ tham khảo 40–30–30, phân biệt 21 câu với 27 lệnh hỏi/ý", () => {
  const config = matrix.createPresetMatrix("cv7991");
  const result = matrix.calculateMatrixSummary(config);
  assert.equal(result.totalPoints, 10);
  assert.equal(result.totalQuestions, 21);
  assert.equal(result.totalItems, 27);
  assert.deepEqual(Object.values(result.byLevel).map((v) => v.points), [4, 3, 3]);
  assert.deepEqual(Object.values(result.byLevel).map((v) => v.percent), [40, 30, 30]);
  assert.equal(config.trueFalseScoring, "unconfirmed");
  assert.equal(validateMatrix(config, meta).canFinalize, false);
});

test("Mẫu Tiểu học không ép tỷ lệ mục tiêu hay bật Đúng/Sai", () => {
  const config = complete("tt27");
  assert.equal(config.targetLevelPercents, null);
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 10);
  assert.ok(!matrix.getActiveQuestionTypes(config).includes("true_false_4"));
  const check = validateMatrix(config, { ...meta, grade: "Lớp 4", durationMinutes: 40 });
  assert.deepEqual(check.errors, []);
  assert.ok(check.warnings.some((message) => message.includes("điểm thành phần")));
  assert.ok(validateMatrix(config, meta).errors.some((message) => message.includes("Khối lớp")));
});

test("Hồ sơ đủ thông tin hoàn thiện được; 10 điểm nhưng thiếu yêu cầu/căn cứ chưa hoàn thiện được", () => {
  const config = complete();
  assert.deepEqual(validateMatrix(config, meta).errors, []);
  config.topics[0].requirements.nhan_biet = "";
  config.guidanceReference = "";
  const result = validateMatrix(config, meta);
  assert.equal(result.canFinalize, false);
  assert.ok(result.errors.some((message) => message.includes("yêu cầu cần đạt")));
  assert.ok(result.errors.some((message) => message.includes("căn cứ")));
});

test("Mỗi ý Đúng/Sai thuộc một mức, cộng đúng điểm theo từng ý", () => {
  const config = complete();
  const row = config.topics.find((r) => matrix.getQuestionPlans(r, "true_false_4", config).length);
  const plans = matrix.getQuestionPlans(row, "true_false_4", config);
  plans[0].parts.forEach((part, index) => { part.level = ["nhan_biet", "thong_hieu", "van_dung", "van_dung"][index]; });
  const stats = matrix.getTopicTypeLevelStats(row, "true_false_4", config);
  assert.equal(stats.count, 1);
  assert.deepEqual(Object.values(stats.levels).map((cell) => cell.count), [1, 1, 2]);
  assert.deepEqual(Object.values(stats.levels).map((cell) => cell.points), [0.25, 0.25, 0.5]);
  assert.ok(validateMatrix(config, meta).errors.some((message) => message.includes("tỷ lệ mục tiêu")));
});

test("Lũy tiến: điểm theo mức là phân bổ tối đa quy ước, không dùng điểm ý như biểu điểm tuyến tính", () => {
  const config = complete();
  config.trueFalseScoring = "progressive";
  const row = config.topics.find((r) => matrix.getQuestionPlans(r, "true_false_4", config).length);
  const plan = matrix.getQuestionPlans(row, "true_false_4", config)[0];
  plan.parts[0].level = "van_dung";
  plan.parts[0].points = 9;
  const stats = matrix.getTopicTypeLevelStats(row, "true_false_4", config);
  assert.equal(stats.levels.van_dung.points, 0.25);
  assert.ok(validateMatrix(config, meta).warnings.some((message) => message.includes("không phải điểm chấm độc lập")));
});

test("Tự luận có điểm riêng theo câu và từng ý, tổng ý không khớp phải báo lỗi", () => {
  const config = complete();
  const row = config.topics[0];
  const plans = matrix.getQuestionPlans(row, "essay", config);
  plans[0].points = 1.5;
  plans[0].parts = [
    { id: "a", label: "a", level: "nhan_biet", points: 0.5 },
    { id: "b", label: "b", level: "van_dung", points: 1 },
  ];
  assert.equal(matrix.getTopicTypeLevelStats(row, "essay", config).points, 1.5);
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 10.5);
  plans[0].parts[1].points = 0.75;
  assert.ok(validateMatrix(config, meta).errors.some((message) => message.includes("tổng điểm các phần trả lời")));
});

test("Đọc JSON cũ giữ nguyên 10 điểm và mô tả, không tự đổi 40–40–20 thành mẫu mới", () => {
  const current = complete();
  const old = { standard: "cv7991", pointsPerQuestion: current.pointsPerQuestion, enabledTypes: current.enabledTypes,
    topics: current.topics.map((row) => ({ id: row.id, topic: row.topic, requirement: "Mô tả cũ", counts: structuredClone(row.counts) })) };
  old.topics[1].counts.essay = { nhan_biet: 0, thong_hieu: 1, van_dung: 0 };
  const config = matrix.normalizeLoadedMatrix(old);
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 10);
  assert.deepEqual(Object.values(matrix.calculateMatrixSummary(config).byLevel).map((v) => v.percent), [40, 40, 20]);
  assert.equal(config.topics[0].requirement, "Mô tả cũ");
  assert.equal(config.topics[0].requirements.nhan_biet, "");
  assert.equal(config.targetLevelPercents, null);
  assert.equal(config.trueFalseScoring, "unconfirmed");
  assert.equal(config.reviewStatus, "draft");
});

test("Round-trip JSON giữ điểm câu/ý, số 0, dạng câu tắt và dữ liệu không hợp lệ không gây crash", () => {
  const config = complete();
  config.pointsPerQuestion.multiple_choice = 0;
  config.enabledTypes = ["essay"];
  const plan = matrix.getQuestionPlans(config.topics[0], "essay", config)[0];
  plan.points = 1.5;
  plan.parts = [{ id: "part-1", label: "a", level: "van_dung", points: 1.5 }];
  const loaded = matrix.normalizeLoadedMatrix(JSON.parse(JSON.stringify(config)));
  assert.equal(loaded.pointsPerQuestion.multiple_choice, 0);
  assert.deepEqual(matrix.getActiveQuestionTypes(loaded), ["essay"]);
  assert.deepEqual(matrix.getQuestionPlans(loaded.topics[0], "essay", loaded)[0], plan);
  assert.doesNotThrow(() => matrix.normalizeLoadedMatrix({ topics: [null, 3, { counts: null, questionPlans: { essay: [null] } }] }));
  loaded.enabledTypes = [];
  assert.deepEqual(matrix.getActiveQuestionTypes(loaded), []);
  assert.equal(matrix.calculateMatrixSummary(loaded).totalPoints, 0);
});

test("Bật/tắt dạng câu chỉ loại khỏi thống kê, không xóa cấu hình đã nhập", () => {
  const config = complete();
  config.enabledTypes = config.enabledTypes.filter((type) => type !== "true_false_4");
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 8);
  config.enabledTypes.push("true_false_4");
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 10);
});

test("Kiểm tra tỷ lệ mục tiêu, thời lượng, điểm 0, thiếu 4 ý và sai khối lớp", () => {
  const config = complete();
  config.targetLevelPercents.van_dung = 20;
  config.pointsPerQuestion.multiple_choice = 0;
  const row = config.topics.find((r) => matrix.getQuestionPlans(r, "true_false_4", config).length);
  matrix.getQuestionPlans(row, "true_false_4", config)[0].parts.pop();
  const result = validateMatrix(config, { ...meta, grade: "Lớp 3", durationMinutes: 0 });
  for (const expected of ["100%", "điểm mỗi câu", "đúng 4 nhận định", "Khối lớp", "Thời gian"]) assert.ok(result.errors.some((message) => message.includes(expected)), expected);
});

test("Chấm Đúng/Sai lũy tiến đủ 0–4 ý đúng và chuẩn hóa điểm tối đa", () => {
  const expected = [0, 0.1, 0.25, 0.5, 1];
  for (let count = 0; count <= 4; count++) {
    const choices = Array.from({ length: 4 }, (_, i) => i < count);
    assert.equal(scoreTrueFalse4(choices, [true, true, true, true], "progressive", 1), expected[count]);
  }
  assert.equal(scoreTrueFalse4([true, true, false, false], [true, true, true, true], "progressive", 2), 0.5);
});

test("Chấm từng ý theo điểm riêng; bỏ trống không được tính đúng khi đáp án false", () => {
  assert.equal(scoreTrueFalse4([true, false, false, null], [true, true, false, false], "per_statement", 1, [0.1, 0.2, 0.3, 0.4]), 0.4);
  assert.equal(scoreTrueFalse4([null, null, null, null], [false, false, false, false], "progressive", 1), 0);
  assert.throws(() => scoreTrueFalse4([], [], "progressive", 1));
  assert.throws(() => scoreTrueFalse4([true, true, true, true], [true, true, true, true], "unconfirmed", 1));
  assert.throws(() => scoreTrueFalse4([true, true, true, true], [true, true, true, true], "per_statement", 1, [0.1, 0.1, 0.1, 0.1]));
});

test("Word chặn bản kiểm tra nghiêm ngặt nếu thiếu thông tin; xuất bản nháp vẫn giữ file sạch chuẩn mẫu và watermark Free", async () => {
  const { buildMatrixDocxBlob } = loadTypeScript("src/lib/exams/exportMatrixDocx.ts");
  const config = matrix.createPresetMatrix("cv7991");
  await assert.rejects(buildMatrixDocxBlob(config, { ...meta, isPro: false }));
  const blob = await buildMatrixDocxBlob(config, { ...meta, isPro: false, draft: true });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  assert.ok(xml.includes("KHUNG MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ"));
  assert.ok(xml.includes("Tổng số câu"));
  assert.ok(!xml.includes("BẢN NHÁP"));
  assert.ok(!xml.includes("Cần bổ sung:"));
  assert.ok(!xml.includes("Vị trí:"));
  const footers = await Promise.all(Object.values(zip.files).filter((f) => /^word\/footer\d+\.xml$/.test(f.name)).map((f) => f.async("string")));
  assert.ok(footers.some((xml) => xml.includes("Bản dùng thử")));
});

test("Word hoàn thiện xuất đủ yêu cầu từng mức, chi tiết câu/ý khi bật, ký duyệt và không watermark Pro", async () => {
  const { buildMatrixDocxBlob } = loadTypeScript("src/lib/exams/exportMatrixDocx.ts");
  const config = complete();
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
  const blob = await buildMatrixDocxBlob(config, { ...meta, teacherName: "Giáo viên kiểm thử", isPro: true });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  for (const text of ["Yêu cầu mức Biết", "Yêu cầu mức Hiểu", "Yêu cầu mức Vận dụng", "III. PHÂN BỔ", "Nhận định a:", "NGƯỜI RA ĐỀ", "Giáo viên kiểm thử"]) assert.ok(xml.includes(text), text);
  assert.ok(!xml.includes("ĐÃ KIỂM TRA CẤU HÌNH"));
  const allXml = await Promise.all(Object.values(zip.files).filter((f) => f.name.endsWith(".xml")).map((f) => f.async("string")));
  assert.ok(allXml.every((xml) => !xml.includes("Bản dùng thử")));
});

test("Các component hiển thị cấu hình/đặc tả render được cả THCS và Tiểu học", () => {
  const { MatrixSettings } = loadTypeScript("src/components/exams/MatrixSettings.tsx");
  const { MatrixSpecification } = loadTypeScript("src/components/exams/MatrixSpecification.tsx");
  const { MatrixQuestionDetails } = loadTypeScript("src/components/exams/MatrixQuestionDetails.tsx");
  for (const standard of ["cv7991", "tt27"]) {
    const config = complete(standard);
    const props = { config, onChange() {} };
    assert.ok(renderToStaticMarkup(React.createElement(MatrixSettings, props)).includes("tham khảo"));
    assert.ok(renderToStaticMarkup(React.createElement(MatrixSpecification, props)).includes("Yêu cầu mức"));
    assert.ok(renderToStaticMarkup(React.createElement(MatrixQuestionDetails, props)).includes("Điểm câu"));
  }
});

test("Điểm gợi ý 1,11 cho câu Đúng/Sai chia các ý tới 2 chữ số và giữ đúng tổng", () => {
  const plan = matrix.createQuestionPlan("tf-rounding", "true_false_4", "nhan_biet", 1.11);
  assert.deepEqual(plan.parts.map((part) => part.points), [0.28, 0.28, 0.28, 0.27]);
  assert.equal(matrix.round2(plan.parts.reduce((sum, part) => sum + part.points, 0)), 1.11);
});

function findElements(element, predicate) {
  if (!React.isValidElement(element)) return [];
  return [
    ...(predicate(element) ? [element] : []),
    ...React.Children.toArray(element.props.children).flatMap((child) => findElements(child, predicate)),
  ];
}

test("Sửa mức độ từng ý qua component cập nhật lại ma trận, thêm/xóa câu không mất dữ liệu cũ", () => {
  const { MatrixQuestionDetails } = loadTypeScript("src/components/exams/MatrixQuestionDetails.tsx");
  let config = complete();
  const onChange = (next) => { config = next; };
  const firstTree = MatrixQuestionDetails({ config, onChange });
  const select = findElements(firstTree, (e) => e.props.id === "matrix-row-0-true_false_4-0-part-0-level")[0];
  select.props.onChange("van_dung");
  const row = config.topics.find((row) => matrix.getQuestionPlans(row, "true_false_4", config).length > 0);
  assert.equal(matrix.getQuestionPlans(row, "true_false_4", config)[0].parts[0].level, "van_dung");
  const initialCount = matrix.getQuestionPlans(config.topics[0], "true_false_4", config).length;
  let tree = MatrixQuestionDetails({ config, onChange });
  findElements(tree, (e) => e.type === "button" && e.props.children instanceof Array && e.props.children.includes("Thêm câu"))[0].props.onClick();
  assert.equal(matrix.getQuestionPlans(config.topics[0], "true_false_4", config).length, initialCount + 1);
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 11);
  tree = MatrixQuestionDetails({ config, onChange });
  findElements(tree, (e) => e.type === "button" && e.props["aria-label"] === `Xóa ${matrix.QUESTION_TYPE_LABELS.true_false_4.short} câu ${initialCount + 1}`)[0].props.onClick();
  assert.equal(matrix.getQuestionPlans(config.topics[0], "true_false_4", config).length, initialCount);
  assert.equal(matrix.getQuestionPlans(config.topics[0], "true_false_4", config)[0].parts[0].level, "van_dung");
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 10);
});

test("Component đặc tả và cấu hình cập nhật từng trường, không tự thay yêu cầu mức khác", () => {
  const { MatrixSpecification } = loadTypeScript("src/components/exams/MatrixSpecification.tsx");
  const { MatrixSettings } = loadTypeScript("src/components/exams/MatrixSettings.tsx");
  let config = complete();
  const onChange = (next) => { config = next; };
  let tree = MatrixSpecification({ config, onChange });
  findElements(tree, (e) => e.type === "textarea")[0].props.onChange({ target: { value: "Yêu cầu mới mức Biết" } });
  assert.equal(config.topics[0].requirements.nhan_biet, "Yêu cầu mới mức Biết");
  assert.equal(config.topics[0].requirements.thong_hieu, "Yêu cầu mức Hiểu");
  tree = MatrixSettings({ config, onChange });
  findElements(tree, (e) => e.type === "input" && e.props.type === "checkbox")[0].props.onChange({ target: { checked: false } });
  assert.equal(config.targetLevelPercents, null);
});