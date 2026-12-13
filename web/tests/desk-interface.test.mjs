import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTypeScript } from "./load-typescript.mjs";

const { MatrixDeskOutline } = loadTypeScript("src/components/exams/MatrixDeskOutline.tsx");
const { MatrixQuickEditor } = loadTypeScript("src/components/exams/MatrixQuickEditor.tsx");
const { AppHeader } = loadTypeScript("src/components/layout/AppHeader.tsx");
const { createFormDraft } = loadTypeScript("src/lib/exams/matrixTemplates.ts");
const { calculateMatrixSummary, formatScoreVi } = loadTypeScript("src/lib/exams/matrix.ts");

const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));

test("Mục lục bàn soạn chỉ dẫn đến phần tồn tại, kể cả khi ẩn đặc tả và không hiện mục Căn cứ không in ra Word", () => {
  for (const standard of ["cv7991", "tt27"]) {
    for (const visible of [true, false]) {
      const draft = createFormDraft(standard);
      draft.matrix.documentProfile.sections.specification = visible;
      const before = JSON.stringify(draft);
      const outline = render(MatrixDeskOutline, { config: draft.matrix });
      const document = render(MatrixQuickEditor, { draft, issues: [], onChange() {}, onAdvanced() {} });
      const links = [...outline.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
      assert.equal(links.length, visible ? 4 : 3);
      for (const id of links) assert.ok(document.includes(`id="${id}"`), `${standard}: ${id}`);
      assert.equal(links.includes("document-specification"), visible);
      assert.equal(links.includes("document-guidance"), false);
      assert.equal(document.includes("document-guidance"), false);
      const ids = [...document.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
      assert.equal(ids.length, new Set(ids).size);
      assert.equal(JSON.stringify(draft), before);
    }
  }
});

test("Tóm tắt bàn soạn phản ánh phân bổ hiện tại, không cố định 10 điểm hay đổi JSON", () => {
  const draft = createFormDraft("tt27");
  draft.matrix.topics[0].counts.multiple_choice.nhan_biet += 2;
  draft.matrix.documentProfile.orientation = "landscape";
  const before = JSON.stringify(draft.matrix);
  const summary = calculateMatrixSummary(draft.matrix);
  assert.notEqual(summary.totalPoints, 10);
  const html = render(MatrixDeskOutline, { config: draft.matrix });
  for (const text of [formatScoreVi(summary.totalPoints), `${summary.totalQuestions} câu độc lập`, `${summary.totalItems} đơn vị đánh giá`, "A4 ngang", "Đủ 10 điểm chưa thay cho duyệt chuyên môn"]) assert.ok(html.includes(text), text);
  assert.equal(JSON.stringify(draft.matrix), before);
});

test("Bảng tài liệu có vùng cuộn focus được bằng bàn phím và tên trợ năng", () => {
  const draft = createFormDraft("cv7991");
  const html = render(MatrixQuickEditor, { draft, issues: [], onChange() {}, onAdvanced() {} });
  const regions = [...html.matchAll(/<div\b[^>]*role="region"[^>]*>/g)].map((match) => match[0]);
  assert.equal(regions.length, 2);
  for (const tag of regions) {
    assert.ok(tag.includes('tabindex="0"'));
    assert.ok(tag.includes('aria-label="Bảng '));
    assert.ok(tag.includes("document-scroll"));
  }
});

test("Header có một trang hiện tại, giữ điều hướng, quota và đăng xuất POST", () => {
  for (const activePath of ["/dashboard", "/classes", "/exams"]) {
    const html = render(AppHeader, { fullName: "Giáo viên thử", email: "fixture@example.invalid", plan: "free", aiCredits: 5, activePath });
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
    assert.match(html, new RegExp(`<a[^>]*aria-current="page"[^>]*href="${activePath}"`));
    for (const href of ["/dashboard", "/classes", "/exams"]) assert.ok(html.includes(`href="${href}"`));
    assert.ok(html.includes("5 lượt AI"));
    assert.match(html, /<form[^>]*action="\/auth\/signout"[^>]*method="post"/);
    assert.ok(html.includes('aria-label="Đăng xuất"'));
  }
});