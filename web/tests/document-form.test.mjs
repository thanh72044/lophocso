import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import JSZip from "jszip";
import { loadTypeScript } from "./load-typescript.mjs";

const forms = loadTypeScript("src/lib/exams/documentProfile.ts");
const matrix = loadTypeScript("src/lib/exams/matrix.ts");
const templates = loadTypeScript("src/lib/exams/matrixTemplates.ts");
const { validateMatrix } = loadTypeScript("src/lib/exams/matrixValidation.ts");
const { matrixFields } = loadTypeScript("src/lib/exams/matrixFields.ts");
const { MatrixDocumentTable } = loadTypeScript("src/components/exams/MatrixDocumentTable.tsx");
const { MatrixQuickEditor } = loadTypeScript("src/components/exams/MatrixQuickEditor.tsx");
const { DocumentFormSettings } = loadTypeScript("src/components/exams/DocumentFormSettings.tsx");
const { buildMatrixDocxBlob } = loadTypeScript("src/lib/exams/exportMatrixDocx.ts");

function elements(element, predicate) {
  if (!React.isValidElement(element)) return [];
  return [...(predicate(element) ? [element] : []), ...React.Children.toArray(element.props.children).flatMap((child) => elements(child, predicate))];
}
function byId(tree, id) { return elements(tree, (element) => element.props.id === id)[0]; }
async function documentXml(draft, extra = {}) {
  const blob = await buildMatrixDocxBlob(draft.matrix, { ...draft, isPro: true, draft: true, ...extra });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  return { xml: await zip.file("word/document.xml").async("string"), zip };
}

test("Khung trống cho mọi môn giữ gợi ý điểm nhưng không cài nội dung chuyên môn hay cách chấm", () => {
  for (const standard of ["cv7991", "tt27"]) {
    const draft = templates.createFormDraft(standard);
    assert.equal(draft.subject, ""); assert.equal(draft.grade, "");
    assert.equal(draft.matrix.assessmentPeriod, "");
    assert.equal(draft.matrix.trueFalseScoring, "unconfirmed");
    assert.equal(matrix.calculateMatrixSummary(draft.matrix).totalPoints, 10);
    for (const row of draft.matrix.topics) {
      assert.equal(row.topic, ""); assert.equal(row.content, ""); assert.equal(row.requirement, "");
      assert.ok(Object.values(row.requirements).every((value) => value === ""));
    }
    assert.equal(validateMatrix(draft.matrix, draft).canFinalize, false);
    const second = templates.createFormDraft(standard);
    draft.matrix.documentProfile.labels.topic = "Thay đổi";
    assert.notEqual(second.matrix.documentProfile.labels.topic, "Thay đổi");
  }
});

test("Biểu mẫu chỉ nhận nhãn, lựa chọn in hợp lệ và giữ giá trị false", () => {
  const profile = forms.normalizeDocumentProfile({ name: " ", orientation: "<script>", labels: { topic: 8, matrixTitle: "A".repeat(250) }, sections: { signatures: false, specification: "false" }, signatureLabels: ["Hiệu trưởng", null], unknown: "không lưu" }, "tt27");
  assert.equal(profile.orientation, "portrait");
  assert.equal(profile.labels.topic, forms.createDocumentProfile("tt27").labels.topic);
  assert.equal(profile.labels.matrixTitle.length, 200);
  assert.equal(profile.sections.signatures, false);
  assert.equal(profile.sections.specification, true);
  assert.equal(profile.signatureLabels[0], "Hiệu trưởng");
  assert.ok(profile.signatureLabels[1]);
  assert.equal(profile.unknown, undefined);
  assert.deepEqual(forms.normalizeDocumentProfile(null, "cv7991"), forms.createDocumentProfile("cv7991"));
});

test("JSON mới lưu/mở/bản sao giữ khung; dữ liệu cũ không bị đổi phân bổ hoặc bắt migration", () => {
  const draft = templates.createTemplateDraft("secondary-math-8");
  draft.matrix.documentProfile.labels.topic = "Chương / Bài";
  draft.matrix.documentProfile.sections.competency = false;
  const loaded = matrix.normalizeLoadedMatrix(JSON.parse(JSON.stringify(draft.matrix)));
  assert.deepEqual(loaded.documentProfile, draft.matrix.documentProfile);
  assert.deepEqual(matrix.calculateMatrixSummary(loaded), matrix.calculateMatrixSummary(draft.matrix));
  const copy = templates.copyMatrixDraft(draft);
  copy.matrix.documentProfile.labels.topic = "Chủ đề khác";
  assert.equal(draft.matrix.documentProfile.labels.topic, "Chương / Bài");
  delete draft.matrix.documentProfile;
  assert.equal(matrix.normalizeLoadedMatrix(draft.matrix).documentProfile, undefined);
});

test("Mẫu mặc định tách theo tài khoản/cấp học, không lưu nội dung đề và chịu được bộ nhớ lỗi", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const profile = forms.createDocumentProfile("cv7991"); profile.labels.topic = "Mẫu riêng A";
  forms.saveDefaultDocumentProfile(storage, "teacher-a", "cv7991", { ...profile, topics: ["Nội dung không được lưu"], userId: "secret" });
  assert.equal(forms.loadDefaultDocumentProfile(storage, "teacher-a", "cv7991").labels.topic, "Mẫu riêng A");
  assert.equal(forms.loadDefaultDocumentProfile(storage, "teacher-b", "cv7991"), null);
  assert.equal(forms.loadDefaultDocumentProfile(storage, "teacher-a", "tt27"), null);
  assert.ok(![...values.values()][0].includes("Nội dung không được lưu"));
  assert.ok(![...values.values()][0].includes("secret"));
  assert.equal(forms.loadDefaultDocumentProfile({ getItem() { throw new Error("Blocked"); } }, "a", "tt27"), null);
  assert.equal(forms.loadDefaultDocumentProfile({ getItem() { return "not-json"; } }, "a", "tt27"), null);
  assert.equal(forms.loadDefaultDocumentProfile({ getItem() { return "null"; } }, "a", "tt27"), null);
  assert.equal(forms.loadDefaultDocumentProfile({ getItem() { return '{"version":99}'; } }, "a", "tt27"), null);
  assert.throws(() => forms.saveDefaultDocumentProfile({ setItem() { throw new Error("Quota"); } }, "a", "tt27", profile));
});

test("Sửa tiêu đề/ẩn phần in qua component chỉ thay biểu mẫu, không đổi nội dung hoặc xác nhận", () => {
  const draft = templates.createTemplateDraft("secondary-math-8");
  draft.matrix.starterTemplate.contentReviewed = true;
  draft.matrix.reviewStatus = "reviewed";
  const before = JSON.stringify(draft.matrix);
  let profile = draft.matrix.documentProfile;
  const props = { standard: "cv7991", onChange(next) { profile = next; }, onSaveDefault() {}, onLoadDefault() {} };
  let tree = DocumentFormSettings({ ...props, profile });
  elements(tree, (element) => element.props["aria-label"] === "Tiêu đề Ma trận")[0].props.onChange({ target: { value: "MA TRẬN CỦA TỔ" } });
  assert.equal(profile.labels.matrixTitle, "MA TRẬN CỦA TỔ");
  tree = DocumentFormSettings({ ...props, profile });
  elements(tree, (element) => element.type === "input" && element.props.type === "checkbox")[0].props.onChange({ target: { checked: false } });
  assert.equal(profile.sections.specification, false);
  assert.equal(JSON.stringify(draft.matrix), before);
});

test("Ô sửa biểu mẫu giữ khoảng trắng đang gõ và ô xóa tạm; chỉ chuẩn hóa khi dùng/in", () => {
  let profile = forms.createDocumentProfile("cv7991");
  const props = { standard: "cv7991", onChange(next) { profile = next; }, onSaveDefault() {}, onLoadDefault() {} };
  const field = () => elements(DocumentFormSettings({ ...props, profile }), (element) => element.props["aria-label"] === "Tiêu đề Ma trận")[0];
  field().props.onChange({ target: { value: "Ma trận " } });
  assert.equal(field().props.value, "Ma trận ");
  field().props.onChange({ target: { value: "" } });
  assert.equal(field().props.value, "");
  assert.equal(forms.normalizeDocumentProfile(profile, "cv7991").labels.matrixTitle, forms.createDocumentProfile("cv7991").labels.matrixTitle);
  assert.equal(profile.labels.matrixTitle, "");
});

test("Điền nội dung trong bảng giữ liên kết, cập nhật số câu/tổng điểm và thêm dòng không trùng mã", () => {
  const draft = templates.createFormDraft("cv7991");
  let config = draft.matrix;
  const before = structuredClone(config);
  const props = { issues: [], onChange(next) { config = next; } };
  let tree = MatrixDocumentTable({ ...props, config });
  byId(tree, matrixFields.topicName(0)).props.onChange({ target: { value: "Phương trình" } });
  tree = MatrixDocumentTable({ ...props, config });
  byId(tree, matrixFields.content(0)).props.onChange({ target: { value: "Giải phương trình\nDữ liệu dán từ Word" } });
  tree = MatrixDocumentTable({ ...props, config });
  byId(tree, matrixFields.count(0, "multiple_choice", "nhan_biet")).props.onChange({ target: { value: "8" } });
  assert.equal(config.topics[0].topic, "Phương trình");
  assert.ok(config.topics[0].content.includes("\n"));
  assert.deepEqual(config.topics[0].questionPlans, before.topics[0].questionPlans);
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 11);
  tree = MatrixDocumentTable({ ...props, config });
  byId(tree, matrixFields.addTopic).props.onClick();
  assert.equal(config.topics.length, before.topics.length + 1);
  assert.equal(new Set(config.topics.map((row) => row.id)).size, config.topics.length);
  assert.equal(config.topics.at(-1).topic, "");
  assert.equal(matrix.calculateMatrixSummary(config).totalPoints, 11);
});

test("Ẩn mục không bỏ validation; các ID và mô tả trợ năng của tài liệu không trùng", () => {
  const draft = templates.createFormDraft("cv7991");
  draft.matrix.documentProfile.sections = { specification: false, questionDetails: false, guidance: false, signatures: false, competency: false };
  const issues = validateMatrix(draft.matrix, draft).issues;
  assert.ok(issues.some((issue) => issue.target.fieldId.includes("requirement")));
  assert.equal(validateMatrix(draft.matrix, draft).canFinalize, false);
  const html = renderToStaticMarkup(React.createElement(MatrixQuickEditor, { draft, issues, onChange() {}, onAdvanced() {} }));
  assert.ok(html.includes("Bản đặc tả đang ẩn"));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const match of html.matchAll(/aria-describedby="([^"]+)"/g)) assert.ok(ids.includes(match[1]), match[1]);
});

test("Nhãn tùy biến có ký tự HTML chỉ là văn bản, không thành mã thực thi", () => {
  const draft = templates.createFormDraft("tt27");
  draft.matrix.documentProfile.labels.matrixTitle = "<script>alert(1)</script>";
  const html = renderToStaticMarkup(React.createElement(MatrixQuickEditor, { draft, issues: [], onChange() {}, onAdvanced() {} }));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>"));
});

test("Word dùng khung tùy biến, hướng giấy, chữ ký và là bảng chỉnh sửa được; giữ watermark", async () => {
  const draft = templates.createTemplateDraft("primary-math-4");
  const profile = draft.matrix.documentProfile;
  profile.orientation = "landscape";
  profile.labels.documentTitle = "HỒ SƠ TỔ CHUYÊN MÔN";
  profile.labels.topic = "NỘI DUNG ĐÁNH GIÁ RIÊNG";
  profile.signatureLabels = ["HIỆU TRƯỞNG", "TỔ TOÁN", "GIÁO VIÊN" ];
  const { xml, zip } = await documentXml(draft, { isPro: false });
  for (const text of ["HỒ SƠ TỔ CHUYÊN MÔN", "NỘI DUNG ĐÁNH GIÁ RIÊNG", "HIỆU TRƯỞNG", "TỔ TOÁN", 'w:orient="landscape"', "<w:tbl>"]) assert.ok(xml.includes(text), text);
  for (const unwanted of ["BẢN NHÁP", "Cần bổ sung:", "Vị trí:"]) assert.ok(!xml.includes(unwanted), unwanted);
  assert.ok(!xml.includes("<w:drawing>"));
  const page = xml.match(/<w:pgSz[^>]+>/)?.[0];
  assert.ok(page);
  const width = Number(page.match(/w:w="(\d+)"/)[1]);
  const height = Number(page.match(/w:h="(\d+)"/)[1]);
  assert.ok(width > height, page);
  assert.ok(Math.abs(width / height - 297 / 210) < 0.001, page);
  assert.ok(await zip.file("word/footer1.xml").async("string").then((text) => text.includes("LopHocSo.vn")));
});

test("Word ẩn phần đã chọn, không xóa dữ liệu hay cho phép hoàn thiện hồ sơ thiếu", async () => {
  const draft = templates.createTemplateDraft("primary-math-4");
  draft.matrix.topics[0].competencyCodes = "NANG_LUC_KIEM_THU";
  draft.matrix.documentProfile.sections = { specification: false, questionDetails: false, guidance: false, signatures: false, competency: false };
  const before = JSON.stringify(draft.matrix);
  const { xml } = await documentXml(draft);
  for (const text of ["II. BẢN ĐẶC TẢ ĐỀ KIỂM TRA", "III. PHÂN BỔ CÂU HỎI", "DUYỆT CỦA BAN GIÁM HIỆU", "NANG_LUC_KIEM_THU"]) assert.ok(!xml.includes(text), text);
  assert.ok(xml.includes(draft.matrix.topics[0].topic));
  assert.equal(JSON.stringify(draft.matrix), before);
  await assert.rejects(buildMatrixDocxBlob(draft.matrix, { ...draft, isPro: true }));
});

test("Khung Word để trống phân bổ vẫn có hàng Bản đặc tả sạch để nhập tiếp", async () => {
  const draft = templates.createFormDraft("tt27");
  draft.matrix.topics = [matrix.createTopicRow("topic-1")];
  const { xml } = await documentXml(draft);
  for (const text of ["Mức 1:", "Mức 2:", "Mức 3:"]) assert.ok(xml.includes(text), text);
  for (const unwanted of ["Chưa nhập yêu cầu cần đạt", "Chưa nhập đơn vị nội dung", "Cần bổ sung:"]) assert.ok(!xml.includes(unwanted), unwanted);
});

test("Hồ sơ tùy biến đủ dữ liệu xuất bản đã kiểm tra, không áp lại mẫu điểm hoặc mất nội dung", async () => {
  const draft = templates.createTemplateDraft("secondary-math-8");
  draft.matrix.trueFalseScoring = "per_statement";
  draft.matrix.starterTemplate.contentReviewed = true;
  draft.matrix.documentProfile.labels.matrixTitle = "MA TRẬN RIÊNG CỦA ĐƠN VỊ";
  draft.matrix.documentProfile.sections.signatures = false;
  assert.equal(validateMatrix(draft.matrix, draft).canFinalize, true);
  const before = JSON.stringify(draft.matrix);
  const { xml } = await documentXml(draft, { draft: false });
  assert.ok(xml.includes("MA TRẬN RIÊNG CỦA ĐƠN VỊ"));
  assert.ok(xml.includes(draft.matrix.topics[0].requirements.nhan_biet));
  assert.ok(!xml.includes("ĐÃ KIỂM TRA CẤU HÌNH"));
  assert.ok(!xml.includes("DUYỆT CỦA BAN GIÁM HIỆU"));
  assert.equal(JSON.stringify(draft.matrix), before);
});

test("Khung CV 7991 tách cột Chủ đề/Nội dung, có tầng Mức độ đánh giá/TNKQ, 3 hàng tổng kết và Bản đặc tả theo Phụ lục 1–2", async () => {
  const draft = templates.createTemplateDraft("secondary-math-8");
  const profile = forms.createDocumentProfile("cv7991");
  assert.equal(profile.orientation, "landscape");
  assert.equal(profile.labels.topic, "Chủ đề/Chương");
  assert.equal(profile.labels.content, "Nội dung/đơn vị kiến thức");
  assert.equal(profile.labels.allocation, "Số câu hỏi ở các mức độ đánh giá");

  const html = renderToStaticMarkup(React.createElement(MatrixQuickEditor, { draft, issues: [], onChange() {}, onAdvanced() {} }));
  for (const phrase of [
    "Chủ đề/Chương",
    "Nội dung/đơn vị kiến thức",
    "Mức độ đánh giá",
    "TNKQ",
    "Nhiều lựa chọn",
    "“Đúng – Sai”",
    "Trả lời ngắn",
    "Tự luận",
    "Tỉ lệ % điểm",
    "Tổng số câu",
    "Tổng số điểm",
    "Tỉ lệ %",
    "Số câu hỏi ở các mức độ đánh giá",
  ]) {
    assert.ok(html.includes(phrase), phrase);
  }

  const { xml } = await documentXml(draft);
  for (const phrase of [
    'w:orient="landscape"',
    "Chủ đề/Chương",
    "Nội dung/đơn vị kiến thức",
    "Mức độ đánh giá",
    "TNKQ",
    "Nhiều lựa chọn",
    "“Đúng – Sai”",
    "Trả lời ngắn",
    "Tự luận",
    "Tổng số câu",
    "Tổng số điểm",
    "Tỉ lệ %",
    "Số câu hỏi ở các mức độ đánh giá",
  ]) {
    assert.ok(xml.includes(phrase), phrase);
  }
  for (const unwanted of ["BẢN NHÁP", "Cần bổ sung:", "Vị trí:", "B45309", "Chú thích (Phụ lục 1"]) {
    assert.ok(!xml.includes(unwanted), unwanted);
  }

  // Trường hợp biên: chỉ Tự luận, chỉ TNKQ hoặc tắt hết không bị vỡ bảng
  for (const enabledTypes of [["essay"], ["multiple_choice"], []]) {
    const edgeDraft = structuredClone(draft);
    edgeDraft.matrix.enabledTypes = enabledTypes;
    const edgeHtml = renderToStaticMarkup(React.createElement(MatrixQuickEditor, { draft: edgeDraft, issues: [], onChange() {}, onAdvanced() {} }));
    assert.ok(edgeHtml.includes("Tổng số điểm"));
    const edgeDoc = await documentXml(edgeDraft);
    assert.ok(edgeDoc.xml.includes("<w:tbl>"));
  }
});

test("Khung TT 27 Tiểu học giữ A4 dọc mặc định, tách Mạch kiến thức/Nội dung và không in dòng Lưu ý hướng dẫn trong Word", async () => {
  const draft = templates.createTemplateDraft("primary-math-4");
  const profile = forms.createDocumentProfile("tt27");
  assert.equal(profile.orientation, "portrait");
  assert.equal(profile.labels.topic, "Mạch kiến thức / Chủ đề");
  assert.equal(profile.labels.content, "Nội dung / Đơn vị kiến thức");

  const { xml } = await documentXml(draft);
  assert.ok(!xml.includes('w:orient="landscape"'));
  for (const phrase of ["Mạch kiến thức / Chủ đề", "Nội dung / Đơn vị kiến thức", "Mức 1", "Mức 2", "Mức 3"]) {
    assert.ok(xml.includes(phrase), phrase);
  }
  assert.ok(!xml.includes("Lưu ý (Điều 7"));
});

test("Mọi bảng Word khóa bố cục fixed với tổng độ rộng cột khớp chính xác vùng in, không tràn cắt viền phải", async () => {
  for (const standard of ["cv7991", "tt27"]) {
    const draft = templates.createFormDraft(standard);
    draft.title = "";
    const { xml } = await documentXml(draft);
    assert.ok(!xml.includes(": ĐỀ KIỂM TRA"));
    const pgSz = xml.match(/<w:pgSz[^>]+>/)?.[0];
    const pgMar = xml.match(/<w:pgMar[^>]+>/)?.[0];
    assert.ok(pgSz && pgMar);
    const pageW = Number(pgSz.match(/w:w="(\d+)"/)[1]);
    const leftM = Number(pgMar.match(/w:left="(\d+)"/)[1]);
    const rightM = Number(pgMar.match(/w:right="(\d+)"/)[1]);
    const usableW = pageW - leftM - rightM;

    const tables = [...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)].map((m) => m[0]);
    assert.ok(tables.length >= 2);
    assert.ok(!xml.includes("<w:pageBreakBefore/>"));
    assert.ok(xml.includes("<w:keepNext/>"));
    for (const tbl of tables) {
      assert.ok(tbl.includes('w:type="fixed"'));
      assert.ok(tbl.includes('<w:jc w:val="center"/>'));
      assert.ok(tbl.includes('<w:tblInd w:type="dxa" w:w="0"/>'));
      assert.ok(tbl.includes("<w:tblCellMar>"));
      assert.ok(!tbl.includes('w:type="pct"'));
      const tblW = Number(tbl.match(/<w:tblW w:type="dxa" w:w="(\d+)"\/>/)?.[1]);
      assert.ok(tblW > 0 && tblW < usableW, `${standard}: tblW=${tblW}, usableW=${usableW}`);
      const gridCols = [...tbl.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));
      assert.ok(gridCols.length > 0);
      assert.equal(gridCols.reduce((a, b) => a + b, 0), tblW);
      const rows = [...tbl.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].map((m) => m[0]);
      for (const row of rows) {
        const tcDxa = [...row.matchAll(/<w:tcW w:type="dxa" w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));
        assert.equal(tcDxa.reduce((a, b) => a + b, 0), tblW);
      }
    }
    assert.ok(tables[0].includes('<w:right w:val="single" w:color="000000" w:sz="8" w:space="0"/>'));
    assert.ok(tables[1].includes('<w:right w:val="single" w:color="000000" w:sz="8" w:space="0"/>'));
  }
});