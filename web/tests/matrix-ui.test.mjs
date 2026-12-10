import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import routerContext from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { loadTypeScript } from "./load-typescript.mjs";

const matrix = loadTypeScript("src/lib/exams/matrix.ts");
const { validateMatrix } = loadTypeScript("src/lib/exams/matrixValidation.ts");
const { matrixFields } = loadTypeScript("src/lib/exams/matrixFields.ts");
const { MatrixBuilder } = loadTypeScript("src/components/exams/MatrixBuilder.tsx");
const { MatrixSettings } = loadTypeScript("src/components/exams/MatrixSettings.tsx");
const { MatrixSpecification } = loadTypeScript("src/components/exams/MatrixSpecification.tsx");
const { MatrixValidationSummary } = loadTypeScript("src/components/exams/MatrixValidationSummary.tsx");
const { matrixFieldClassName } = loadTypeScript("src/components/exams/MatrixFieldFeedback.tsx");
const meta = { title: "Kiểm tra", subject: "Toán", grade: "Lớp 8", durationMinutes: 45 };

function elements(element, predicate) {
  if (!React.isValidElement(element)) return [];
  return [
    ...(predicate(element) ? [element] : []),
    ...React.Children.toArray(element.props.children).flatMap((child) => elements(child, predicate)),
  ];
}

function byId(tree, id) { return elements(tree, (element) => element.props.id === id)[0]; }
function render(component, props) { return renderToStaticMarkup(React.createElement(component, props)); }

function renderBuilder(initialExam = null) {
  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
  const before = names.map((name) => process.env[name]);
  // Chỉ render SSR, không đăng nhập hoặc gửi truy vấn ra Supabase.
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://matrix-ui-tests.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "matrix-ui-tests-public-anon-key";
  const router = { back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {} };
  try {
    return renderToStaticMarkup(React.createElement(routerContext.AppRouterContext.Provider, { value: router },
      React.createElement(MatrixBuilder, { userId: "test-user", schoolName: "", teacherName: "", isPro: true, initialExam, initialView: "advanced" })));
  } finally {
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name];
      else process.env[name] = before[index];
    });
  }
}

test("Đề mới để trống tên/môn/khối, gợi ý màu mờ và không có thanh nhắc cố định", () => {
  const html = renderBuilder();
  for (const id of [matrixFields.title, matrixFields.subject, matrixFields.grade]) {
    const tag = html.match(new RegExp(`<(?:input|select)\\b[^>]*id="${id}"[^>]*>`))?.[0];
    assert.ok(tag, id);
    if (id === matrixFields.title) assert.ok(tag.includes('value=""'));
    else assert.ok(tag.includes('data-empty="true"'));
  }
  assert.ok(html.includes('<option value="" selected="">Chọn môn học</option>'));
  assert.ok(html.includes('<option value="" selected="">Chọn khối lớp</option>'));
  assert.ok(!html.includes("sticky bottom-"));
  assert.ok(!html.includes("Đến mục còn thiếu"));
  for (const label of ["Xuất Word đã kiểm tra", "Lưu đã kiểm tra"]) {
    assert.match(html, new RegExp(`<button[^>]*disabled=""[^>]*>${label}</button>`));
  }
  const draftButton = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
    .find(([, , content]) => content.replace(/<[^>]*>/g, "").trim() === "Tải Word (.docx)");
  assert.ok(draftButton);
  assert.doesNotMatch(draftButton[1], /\sdisabled(?:=|\s|$)/);
});

test("Mở đề đã lưu giữ tên, môn, khối, thời điểm, cách chấm và toàn bộ ma trận", () => {
  const config = matrix.createPresetMatrix("cv7991");
  config.assessmentPeriod = "endterm_2";
  config.trueFalseScoring = "per_statement";
  const before = JSON.stringify(config);
  const html = renderBuilder({ id: "saved-exam", title: "Đề đã nhập", subject: "Ngữ văn", grade: "Lớp 9", standard_type: "cv7991", duration_minutes: 90, matrix: config });
  for (const value of ["Ngữ văn", "Lớp 9", "endterm_2", "per_statement"]) assert.ok(html.includes(`<option value="${value}" selected="">`), value);
  assert.ok(html.includes('value="Đề đã nhập"'));
  for (const id of [matrixFields.subject, matrixFields.grade, matrixFields.period, matrixFields.trueFalseScoring]) {
    assert.match(html, new RegExp(`<select[^>]*id="${id}"[^>]*data-empty="false"`));
  }
  assert.equal(JSON.stringify(config), before);
});

test("Thời điểm và cách chấm chưa chọn có giá trị rỗng, chọn/bỏ chọn chỉ đổi đúng trường", () => {
  let config = matrix.createPresetMatrix("cv7991");
  const before = structuredClone(config);
  const onChange = (next) => { config = next; };
  let tree = MatrixSettings({ config, onChange });
  for (const id of [matrixFields.period, matrixFields.trueFalseScoring]) {
    const select = byId(tree, id);
    assert.equal(select.props.value, "");
    assert.equal(select.props["data-empty"], true);
    assert.ok(elements(select, (element) => element.type === "option" && element.props.value === "").length === 1);
  }
  byId(tree, matrixFields.period).props.onChange({ target: { value: "midterm_1" } });
  tree = MatrixSettings({ config, onChange });
  assert.equal(byId(tree, matrixFields.period).props["data-empty"], false);
  byId(tree, matrixFields.trueFalseScoring).props.onChange({ target: { value: "per_statement" } });
  assert.deepEqual(config, { ...before, assessmentPeriod: "midterm_1", trueFalseScoring: "per_statement" });
  tree = MatrixSettings({ config, onChange });
  byId(tree, matrixFields.trueFalseScoring).props.onChange({ target: { value: "" } });
  tree = MatrixSettings({ config, onChange });
  byId(tree, matrixFields.period).props.onChange({ target: { value: "" } });
  assert.deepEqual(config, before);
});

test("Phân biệt chưa chọn với Khác/Ôn tập, giữ lựa chọn cũ và không bỏ kiểm tra điều kiện hoàn thiện", () => {
  for (const period of ["", "other", "midterm_1", "endterm_1", "midterm_2", "endterm_2"]) {
    const config = matrix.createPresetMatrix("cv7991");
    config.assessmentPeriod = period;
    const loaded = matrix.normalizeLoadedMatrix(JSON.parse(JSON.stringify(config)));
    assert.deepEqual(loaded, config);
    const select = byId(MatrixSettings({ config: loaded, onChange() {} }), matrixFields.period);
    assert.equal(select.props.value, period);
    assert.equal(select.props["data-empty"], period === "");
    assert.equal(validateMatrix(loaded, meta).issues.some((issue) => issue.target.fieldId === matrixFields.period), period === "" || period === "other");
  }
  for (const raw of [{}, { assessmentPeriod: null }, { assessmentPeriod: "invalid" }]) assert.equal(matrix.normalizeLoadedMatrix(raw).assessmentPeriod, "");
});

test("Đặc tả để rỗng nội dung/yêu cầu, định nghĩa mức chỉ là placeholder và gợi ý được thu gọn", () => {
  for (const standard of ["cv7991", "tt27"]) {
    const config = matrix.createPresetMatrix(standard);
    const before = JSON.stringify(config);
    const validation = validateMatrix(config, { ...meta, grade: standard === "tt27" ? "Lớp 4" : "Lớp 8" });
    const tree = MatrixSpecification({ config, issues: validation.issues, onChange() {} });
    for (const level of matrix.COGNITIVE_LEVELS) {
      const field = byId(tree, matrixFields.requirement(0, level));
      assert.equal(field.props.value, "");
      assert.equal(field.props.placeholder, matrix.getCognitiveDescriptions(standard)[level]);
    }
    const hints = elements(tree, (element) => element.type === "details");
    assert.equal(hints.length, config.topics.length);
    hints.forEach((hint) => assert.equal(hint.props.open, undefined));
    const html = render(MatrixSpecification, { config, issues: validation.issues, onChange() {} });
    assert.ok(!/text-red-|bg-red-|border-red-/.test(html));
    assert.equal(JSON.stringify(config), before);
  }
  assert.ok(matrixFieldClassName.includes("placeholder:text-slate-400"));
  assert.ok(matrixFieldClassName.includes("data-[empty=true]:text-slate-400"));
  assert.ok(matrixFieldClassName.includes("[&>option]:text-slate-900"));
});

test("Không nhắc lũy tiến khi chưa chọn; chỉ mở kiểm tra/gợi ý khi cần", () => {
  const config = matrix.createPresetMatrix("cv7991");
  let html = render(MatrixSettings, { config, onChange() {} });
  assert.ok(!html.includes("Điểm chia đều cho 4 nhận định"));
  config.trueFalseScoring = "progressive";
  html = render(MatrixSettings, { config, onChange() {} });
  assert.ok(html.includes("không phải biểu điểm chấm từng nhận định"));
  const validation = validateMatrix(config, meta);
  const tree = MatrixValidationSummary({ validation, onNavigate() {} });
  assert.equal(tree.type, "details");
  assert.equal(tree.props.open, undefined);
  assert.equal(elements(tree, (element) => element.props["aria-live"] === "polite").length, 0);
});