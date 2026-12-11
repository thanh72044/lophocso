import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import routerContext from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import JSZip from "jszip";
import { loadTypeScript } from "./load-typescript.mjs";

const matrix = loadTypeScript("src/lib/exams/matrix.ts");
const templates = loadTypeScript("src/lib/exams/matrixTemplates.ts");
const rules = loadTypeScript("src/lib/exams/assessmentRules.ts");
const { validateMatrix } = loadTypeScript("src/lib/exams/matrixValidation.ts");
const { matrixFields } = loadTypeScript("src/lib/exams/matrixFields.ts");
const { MatrixStart } = loadTypeScript("src/components/exams/MatrixStart.tsx");
const { MatrixQuickEditor } = loadTypeScript("src/components/exams/MatrixQuickEditor.tsx");
const { MatrixBuilder } = loadTypeScript("src/components/exams/MatrixBuilder.tsx");
const { MatrixPreview } = loadTypeScript("src/components/exams/MatrixPreview.tsx");

function elements(element, predicate) {
  if (!React.isValidElement(element)) return [];
  return [...(predicate(element) ? [element] : []), ...React.Children.toArray(element.props.children).flatMap((child) => elements(child, predicate))];
}
function byId(tree, id) { return elements(tree, (element) => element.props.id === id)[0]; }
function renderBuilder(initialExam = null, props = {}) {
  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
  const before = names.map((name) => process.env[name]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://template-tests.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "template-tests-public-anon-key";
  const router = { back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {} };
  try { return renderToStaticMarkup(React.createElement(routerContext.AppRouterContext.Provider, { value: router }, React.createElement(MatrixBuilder, { userId: "test", teacherName: "", schoolName: "", isPro: false, initialExam, ...props }))); }
  finally { names.forEach((name, index) => { if (before[index] === undefined) delete process.env[name]; else process.env[name] = before[index]; }); }
}

test("Mẫu cho đủ ba cấp có nội dung thực để sửa, đủ 10 điểm, không lẫn chuẩn hoặc mặc định cách chấm", () => {
  assert.deepEqual(templates.MATRIX_TEMPLATES.map((item) => item.stage), ["Tiểu học", "THCS", "THPT"]);
  for (const template of templates.MATRIX_TEMPLATES) {
    const draft = templates.createTemplateDraft(template.id);
    assert.equal(draft.matrix.standard, rules.getStandardForGrade(draft.grade));
    assert.equal(matrix.calculateMatrixSummary(draft.matrix).totalPoints, 10);
    assert.equal(draft.matrix.trueFalseScoring, "unconfirmed");
    assert.equal(draft.matrix.starterTemplate.contentReviewed, false);
    for (const row of draft.matrix.topics) {
      assert.ok(row.topic.trim() && row.content.trim());
      matrix.COGNITIVE_LEVELS.forEach((level) => assert.ok(row.requirements[level].length > 20));
    }
    const issues = validateMatrix(draft.matrix, draft).issues;
    assert.ok(issues.some((issue) => issue.target.fieldId === matrixFields.templateReview));
    assert.ok(issues.every((issue) => [matrixFields.templateReview, matrixFields.trueFalseScoring].includes(issue.target.fieldId)));
  }
  assert.throws(() => templates.createTemplateDraft("unknown"));
});

test("Mẫu minh họa chỉ hoàn thiện khi rà soát và xác nhận chấm; thay đổi nội dung hủy xác nhận", () => {
  let draft = templates.createTemplateDraft("secondary-math-8");
  draft.matrix.trueFalseScoring = "per_statement";
  assert.equal(validateMatrix(draft.matrix, draft).canFinalize, false);
  let tree = MatrixQuickEditor({ draft, issues: [], onChange(next) { draft = next; }, onAdvanced() {} });
  elements(tree, (e) => e.type === "input" && e.props.type === "checkbox")[0].props.onChange({ target: { checked: true } });
  assert.equal(validateMatrix(draft.matrix, draft).canFinalize, true);
  const oldScore = matrix.calculateMatrixSummary(draft.matrix);
  const untouched = draft.matrix.topics[0].requirements.thong_hieu;
  tree = MatrixQuickEditor({ draft, issues: [], onChange(next) { draft = next; }, onAdvanced() {} });
  byId(tree, matrixFields.requirement(0, "nhan_biet")).props.onChange({ target: { value: "Yêu cầu đã điều chỉnh" } });
  assert.equal(draft.matrix.topics[0].requirements.nhan_biet, "Yêu cầu đã điều chỉnh");
  assert.equal(draft.matrix.topics[0].requirements.thong_hieu, untouched);
  assert.equal(draft.matrix.starterTemplate.contentReviewed, false);
  assert.deepEqual(matrix.calculateMatrixSummary(draft.matrix), oldScore);
});

test("Dựng cấu trúc cho 1–12 nội dung giữ nguyên câu, điểm, tỷ lệ và ID riêng; không tự bịa YCCD", () => {
  for (const grade of ["Lớp 1", "Lớp 5", "Lớp 6", "Lớp 12"]) {
    for (const count of [1, 2, 5, 12]) {
      const draft = templates.createStructureDraft({ grade, subject: "Toán", period: "endterm_1", durationMinutes: 45, scope: Array.from({ length: count }, (_, i) => `Nội dung ${i + 1}`).join("\n") });
      const expected = matrix.calculateMatrixSummary(matrix.createPresetMatrix(draft.matrix.standard));
      const actual = matrix.calculateMatrixSummary(draft.matrix);
      assert.equal(actual.totalPoints, 10);
      assert.equal(actual.totalQuestions, expected.totalQuestions);
      assert.deepEqual(actual.byLevel, expected.byLevel);
      assert.deepEqual(actual.byType, expected.byType);
      const ids = [];
      draft.matrix.topics.forEach((row) => {
        assert.ok(Object.values(row.requirements).every((value) => value === ""));
        for (const type of ["essay", "true_false_4"]) for (const plan of matrix.getQuestionPlans(row, type, draft.matrix)) { ids.push(plan.id, ...plan.parts.map((part) => part.id)); }
      });
      assert.equal(ids.length, new Set(ids).size);
    }
  }
  for (const scope of ["\n ", Array(14).join("Nội dung\n")]) assert.throws(() => templates.createStructureDraft({ grade: "Lớp 4", subject: "Toán", period: "endterm_1", durationMinutes: 40, scope }));
  assert.throws(() => templates.createStructureDraft({ grade: "Lớp 13", subject: "", period: "", durationMinutes: NaN, scope: "A" }));
});

test("Sao chép sâu hồ sơ giữ bản gốc, giữ phân bổ, chỉ đánh dấu bản nháp cần duyệt lại", () => {
  const source = templates.createTemplateDraft("primary-math-4");
  source.matrix.reviewStatus = "reviewed";
  source.matrix.starterTemplate.contentReviewed = true;
  source.matrix.topics[0].competencyCodes = "Năng lực kiểm thử";
  const before = JSON.stringify(source);
  const copy = templates.copyMatrixDraft(source);
  assert.equal(copy.title, `${source.title} (bản sao)`);
  assert.equal(copy.matrix.reviewStatus, "draft");
  assert.equal(copy.matrix.starterTemplate.contentReviewed, false);
  assert.deepEqual(matrix.calculateMatrixSummary(copy.matrix), matrix.calculateMatrixSummary(source.matrix));
  copy.matrix.topics[0].requirements.nhan_biet = "Thay đổi bản sao";
  assert.equal(JSON.stringify(source), before);
  const old = { ...source, matrix: { ...source.matrix } }; delete old.matrix.starterTemplate;
  assert.equal(templates.copyMatrixDraft(old).matrix.starterTemplate.contentReviewed, false);
});

test("TT27 phân biệt bài kiểm tra có điểm với nhận xét; kiểm tra môn và giữa kỳ theo khối", () => {
  assert.deepEqual(rules.getPrimaryPeriodicSubjects("Lớp 1"), ["Toán", "Tiếng Việt (Tiểu học)"]);
  assert.ok(rules.getPrimaryPeriodicSubjects("Lớp 3").includes("Tin học và Công nghệ (Tiểu học)"));
  assert.ok(!rules.getPrimaryPeriodicSubjects("Lớp 3").includes("Khoa học (Tiểu học)"));
  assert.ok(rules.getPrimaryPeriodicSubjects("Lớp 4").includes("Khoa học (Tiểu học)"));
  const draft = templates.createTemplateDraft("primary-math-4"); draft.matrix.starterTemplate.contentReviewed = true;
  for (const [grade, subject, period, allowed] of [
    ["Lớp 1", "Toán", "midterm_1", false], ["Lớp 3", "Tiếng Việt (Tiểu học)", "midterm_2", false],
    ["Lớp 4", "Toán", "midterm_1", true], ["Lớp 5", "Tiếng Việt (Tiểu học)", "midterm_2", true],
    ["Lớp 4", "Khoa học (Tiểu học)", "midterm_1", false], ["Lớp 5", "Khoa học (Tiểu học)", "endterm_1", true],
    ["Lớp 3", "Tiếng Anh", "endterm_2", true], ["Lớp 2", "Tiếng Anh", "endterm_1", false],
    ["Lớp 4", "Đạo đức (Tiểu học)", "endterm_2", false],
  ]) {
    draft.matrix.assessmentPeriod = period;
    const result = validateMatrix(draft.matrix, { ...draft, grade, subject });
    assert.equal(result.canFinalize, allowed, `${grade} ${subject} ${period}`);
    if (!allowed) assert.ok(result.issues.some((issue) => issue.id.includes("primary-scope")));
  }
});

test("Lưu ý CV7991 đúng phạm vi, có TT22 và TT89/2026, nhắc đề chung đúng khối/thời điểm", () => {
  for (const grade of ["Lớp 5", "Lớp 9", "Lớp 12"]) {
    const standard = rules.getStandardForGrade(grade);
    assert.ok(rules.getAssessmentNotes(standard, grade, "endterm_1").some((text) => text.includes("đề chung")));
    assert.ok(!rules.getAssessmentNotes(standard, grade, "midterm_1").some((text) => text.includes("đề chung")));
  }
  const secondary = rules.getAssessmentNotes("cv7991", "Lớp 8", "endterm_1").join(" ");
  for (const phrase of ["TT22", "70 tiết", "60–90", "120", "THPT", "THCS", "chuyển điểm", "TT89/2026"]) assert.ok(secondary.includes(phrase), phrase);
  assert.ok(!secondary.includes("đề chung"));
});

test("Đề mới mở khung sẵn; đề đã lưu mở tài liệu điền tại chỗ, không mất giá trị cũ", () => {
  const html = renderBuilder();
  assert.ok(html.includes("Khung có sẵn — thầy cô chỉ điền nội dung"));
  assert.ok(html.includes("Mở khung THCS / THPT"));
  assert.ok(html.includes("Mở khung Tiểu học"));
  assert.equal((html.match(/Dùng mẫu này/g) ?? []).length, 3);
  assert.ok(!html.includes('id="matrix-table"'));
  assert.ok(!html.includes('id="exam-title"'));
  const draft = templates.createTemplateDraft("primary-math-4");
  const before = JSON.stringify(draft);
  const saved = renderBuilder({ id: "saved", title: draft.title, subject: draft.subject, grade: draft.grade, duration_minutes: 40, matrix: draft.matrix });
  assert.ok(saved.includes("Điền Ma trận &amp; Bản đặc tả"));
  assert.ok(saved.includes("Hồ sơ Ma trận và Bản đặc tả có thể điền"));
  assert.ok(saved.includes(draft.matrix.topics[0].requirements.nhan_biet));
  assert.ok(saved.includes('id="matrix-table"'));
  assert.equal(JSON.stringify(draft), before);
  assert.ok(renderToStaticMarkup(React.createElement(MatrixStart, { onStart() {}, onAdvanced() {} })).includes("chưa phải thư viện đủ mọi môn/lớp"));
});

test("Chỉnh nhanh có mô tả trợ năng hợp lệ, giữ khối cũ sai chế độ để sửa và không tự xóa dữ liệu", () => {
  const draft = templates.createStructureDraft({ grade: "Lớp 4", subject: "Toán", period: "midterm_1", durationMinutes: 40, scope: "Phép tính\nĐo lường" });
  draft.grade = "Lớp 8";
  const html = renderToStaticMarkup(React.createElement(MatrixQuickEditor, { draft, issues: validateMatrix(draft.matrix, draft).issues, onChange() {}, onAdvanced() {} }));
  assert.ok(html.includes('<option selected="">Lớp 8</option>'));
  for (const match of html.matchAll(/aria-describedby="([^"]+)"/g)) assert.ok(html.includes(`id="${match[1]}"`), match[1]);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size);
});

test("Xem trước phản ánh ngay thay đổi nội dung, thống kê không đổi và không render HTML do người dùng nhập", () => {
  const draft = templates.createTemplateDraft("high-math-10");
  draft.matrix.topics[0].topic = "<script>alert(1)</script>";
  draft.matrix.topics[0].competencyCodes = "TDLL";
  const html = renderToStaticMarkup(React.createElement(MatrixPreview, { draft }));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("TDLL"));
  for (const phrase of ["10,00 / 10", "21", "27", "40%", "30%", "chưa phải đề có câu hỏi"]) assert.ok(html.includes(phrase), phrase);
});

test("JSON giữ nguồn mẫu/mã năng lực nhưng tải lại yêu cầu duyệt; Word nháp ghi nguồn và không cho xuất hoàn thiện sớm", async () => {
  const draft = templates.createTemplateDraft("primary-math-4");
  draft.matrix.topics[0].competencyCodes = "Năng lực kiểm thử";
  draft.matrix.starterTemplate.contentReviewed = true;
  const loaded = matrix.normalizeLoadedMatrix(JSON.parse(JSON.stringify(draft.matrix)));
  assert.equal(loaded.topics[0].competencyCodes, "Năng lực kiểm thử");
  assert.equal(loaded.starterTemplate.id, "primary-math-4");
  assert.equal(loaded.starterTemplate.contentReviewed, false);
  const { buildMatrixDocxBlob } = loadTypeScript("src/lib/exams/exportMatrixDocx.ts");
  await assert.rejects(buildMatrixDocxBlob(loaded, { ...draft, isPro: true }));
  const blob = await buildMatrixDocxBlob(loaded, { ...draft, draft: true, isPro: false });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  for (const phrase of ["Năng lực kiểm thử", "Mức 1", "Mạch kiến thức / Chủ đề"]) assert.ok(xml.includes(phrase), phrase);
  for (const unwanted of ["BẢN NHÁP", "Cần bổ sung:", "Vị trí:", "Lưu ý (Điều 7"]) assert.ok(!xml.includes(unwanted), unwanted);
});

test("Route bản sao kiểm tra chủ sở hữu, không ghi DB khi mở, ID bản mới null và remount theo nguồn", () => {
  const source = fs.readFileSync(new URL("../src/app/exams/matrix/page.tsx", import.meta.url), "utf8");
  for (const phrase of ['.eq("user_id", user.id)', 'if (!examRow) notFound()', "id: null", "copyMatrixDraft(", "key={`${isCopy"]) assert.ok(source.includes(phrase), phrase);
  assert.ok(!/\.insert\(|\.update\(/.test(source));
});