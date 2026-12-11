import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import routerContext from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { loadTypeScript } from "./load-typescript.mjs";

const defaults = loadTypeScript("src/lib/profile/teachingDefaults.ts");
const { createFormDraft, createTemplateDraft } = loadTypeScript(
  "src/lib/exams/matrixTemplates.ts"
);
const { createPresetMatrix } = loadTypeScript("src/lib/exams/matrix.ts");
const { MatrixStart } = loadTypeScript("src/components/exams/MatrixStart.tsx");
const { MatrixBuilder } = loadTypeScript("src/components/exams/MatrixBuilder.tsx");

test("extractTeachingDefaults xử lý an toàn metadata rỗng hoặc sai kiểu", () => {
  assert.deepEqual(defaults.extractTeachingDefaults(null), {
    defaultGrade: "",
    defaultClassId: "",
    defaultClassName: "",
    defaultSubject: "",
  });
  assert.deepEqual(
    defaults.extractTeachingDefaults({
      default_grade: "  Lớp 8 ",
      default_class_id: "cls-1",
      default_class_name: " 8A1 ",
      default_subject: " Toán ",
    }),
    {
      defaultGrade: "Lớp 8",
      defaultClassId: "cls-1",
      defaultClassName: "8A1",
      defaultSubject: "Toán",
    }
  );
  assert.deepEqual(
    defaults.extractTeachingDefaults({
      default_grade: 123,
      default_class_name: null,
    }),
    {
      defaultGrade: "",
      defaultClassId: "",
      defaultClassName: "",
      defaultSubject: "",
    }
  );
});

test("resolveTeachingDefaultsWithClasses đồng bộ lại tên lớp và khối mới nhất từ danh sách lớp", () => {
  const resolved = defaults.resolveTeachingDefaultsWithClasses(
    {
      defaultGrade: "Lớp 7",
      defaultClassId: "cls-8a1",
      defaultClassName: "7A1",
      defaultSubject: "Toán",
    },
    [{ id: "cls-8a1", name: "8A1", grade: "Lớp 8" }]
  );
  assert.equal(resolved.defaultClassName, "8A1");
  assert.equal(resolved.defaultGrade, "Lớp 8");
  assert.equal(resolved.defaultSubject, "Toán");
});

test("applyTeachingDefaultsToDraft tự điền Khối, Môn, Tiêu đề khi cùng cấp học và bỏ qua khi lệch cấp", () => {
  const teacherTHCS = {
    defaultGrade: "Lớp 8",
    defaultClassId: "cls-1",
    defaultClassName: "8A1",
    defaultSubject: "Toán",
  };

  // Mở khung THCS/THPT (CV 7991) -> điền sẵn đầy đủ
  const draft7991 = defaults.applyTeachingDefaultsToDraft(
    createFormDraft("cv7991"),
    teacherTHCS
  );
  assert.equal(draft7991.grade, "Lớp 8");
  assert.equal(draft7991.subject, "Toán");
  assert.equal(draft7991.title, "Đề kiểm tra Toán — Lớp 8A1");

  // Giáo viên THCS mở khung Tiểu học (TT 27) -> không gắn Lớp 8 / 8A1 gây sai cấp học
  const draftTT27 = defaults.applyTeachingDefaultsToDraft(
    createFormDraft("tt27"),
    teacherTHCS
  );
  assert.equal(draftTT27.grade, "");
  assert.equal(draftTT27.subject, "Toán");
  assert.equal(draftTT27.title, "Đề kiểm tra Toán");

  // Giáo viên Tiểu học mở khung THCS (CV 7991) -> không điền môn Tiểu học hoặc Lớp 4
  const teacherPrimary = {
    defaultGrade: "Lớp 4",
    defaultClassId: "",
    defaultClassName: "4B",
    defaultSubject: "Khoa học (Tiểu học)",
  };
  const crossDraft = defaults.applyTeachingDefaultsToDraft(
    createFormDraft("cv7991"),
    teacherPrimary
  );
  assert.equal(crossDraft.grade, "");
  assert.equal(crossDraft.subject, "");
  assert.equal(crossDraft.title, "Đề kiểm tra");

  // Giáo viên Tiểu học mở khung Tiểu học (TT 27) -> điền đầy đủ
  const matchedPrimary = defaults.applyTeachingDefaultsToDraft(
    createFormDraft("tt27"),
    teacherPrimary
  );
  assert.equal(matchedPrimary.grade, "Lớp 4");
  assert.equal(matchedPrimary.subject, "Khoa học (Tiểu học)");
  assert.equal(
    matchedPrimary.title,
    "Đề kiểm tra Khoa học (Tiểu học) — Lớp 4B"
  );
});

test("applyTeachingDefaultsToDraft không ghi đè đề mẫu hoặc đề đã có môn/khối", () => {
  const template = createTemplateDraft("high-math-10");
  const applied = defaults.applyTeachingDefaultsToDraft(template, {
    defaultGrade: "Lớp 7",
    defaultClassId: "",
    defaultClassName: "7A2",
    defaultSubject: "Ngữ văn",
  });
  assert.equal(applied.grade, "Lớp 10");
  assert.equal(applied.subject, "Toán");
  assert.equal(applied.title, template.title);
});

test("MatrixStart hiển thị hồ sơ đang liên kết và đặt sẵn khối/môn trong form dựng cấu trúc", () => {
  const html = renderToStaticMarkup(
    React.createElement(MatrixStart, {
      onStart() {},
      onAdvanced() {},
      teachingDefaults: {
        defaultGrade: "Lớp 8",
        defaultClassId: "cls-1",
        defaultClassName: "8A1",
        defaultSubject: "Ngữ văn",
      },
    })
  );
  assert.ok(html.includes("Liên kết từ hồ sơ giáo viên"));
  assert.ok(html.includes("Lớp 8A1 (Lớp 8) · Môn Ngữ văn"));
  assert.ok(html.includes("Mở nháp ngay theo hồ sơ"));
  assert.ok(html.includes("Khớp hồ sơ"));
  assert.ok(html.includes('<option selected="">Lớp 8</option>'));
  assert.ok(html.includes('<option selected="">Ngữ văn</option>'));
});

test("MatrixBuilder dùng mặc định cho nháp mới nhưng giữ nguyên đề đã lưu", () => {
  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
  const before = names.map((name) => process.env[name]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://teaching-defaults-test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "teaching-defaults-public-key";
  const router = {
    back() {},
    forward() {},
    refresh() {},
    push() {},
    replace() {},
    prefetch() {},
  };
  const teacherDefaults = {
    defaultGrade: "Lớp 8",
    defaultClassId: "cls-1",
    defaultClassName: "8A1",
    defaultSubject: "Toán",
  };
  try {
    const htmlNew = renderToStaticMarkup(
      React.createElement(
        routerContext.AppRouterContext.Provider,
        { value: router },
        React.createElement(MatrixBuilder, {
          userId: "test-user",
          schoolName: "THCS Nguyễn Du",
          teacherName: "Thầy Nhân",
          isPro: true,
          initialExam: null,
          initialView: "advanced",
          teachingDefaults: teacherDefaults,
        })
      )
    );
    assert.ok(htmlNew.includes('value="Đề kiểm tra Toán — Lớp 8A1"'));
    assert.ok(htmlNew.includes('<option value="Toán" selected="">'));
    assert.ok(htmlNew.includes('<option value="Lớp 8" selected="">'));
    assert.ok(htmlNew.includes("Lớp liên kết: 8A1"));

    const htmlSaved = renderToStaticMarkup(
      React.createElement(
        routerContext.AppRouterContext.Provider,
        { value: router },
        React.createElement(MatrixBuilder, {
          userId: "test-user",
          schoolName: "THCS Nguyễn Du",
          teacherName: "Thầy Nhân",
          isPro: true,
          initialExam: {
            id: "exam-1",
            title: "Kiểm tra Văn 9",
            subject: "Ngữ văn",
            grade: "Lớp 9",
            standard_type: "cv7991",
            duration_minutes: 90,
            matrix: createPresetMatrix("cv7991"),
          },
          initialView: "advanced",
          teachingDefaults: teacherDefaults,
        })
      )
    );
    assert.ok(htmlSaved.includes('value="Kiểm tra Văn 9"'));
    assert.ok(htmlSaved.includes('<option value="Ngữ văn" selected="">'));
    assert.ok(htmlSaved.includes('<option value="Lớp 9" selected="">'));
    assert.ok(!htmlSaved.includes("Lớp liên kết: 8A1"));
  } finally {
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name];
      else process.env[name] = before[index];
    });
  }
});

