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
const { createPresetMatrix, normalizeLoadedMatrix } = loadTypeScript(
  "src/lib/exams/matrix.ts"
);
const { MatrixStart } = loadTypeScript("src/components/exams/MatrixStart.tsx");
const { MatrixQuickEditor } = loadTypeScript(
  "src/components/exams/MatrixQuickEditor.tsx"
);
const { MatrixBuilder } = loadTypeScript(
  "src/components/exams/MatrixBuilder.tsx"
);
const { ProfileForm } = loadTypeScript(
  "src/components/dashboard/ProfileForm.tsx"
);
const { StandardQuickRefCard } = loadTypeScript(
  "src/components/dashboard/StandardQuickRefCard.tsx"
);
const { ExamsList } = loadTypeScript("src/components/exams/ExamsList.tsx");

function withFakeRouterAndSupabase(fn) {
  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
  const before = names.map((name) => process.env[name]);
  process.env.NEXT_PUBLIC_SUPABASE_URL =
    "https://teaching-defaults-test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "teaching-defaults-public-key";
  const router = {
    back() {},
    forward() {},
    refresh() {},
    push() {},
    replace() {},
    prefetch() {},
  };
  try {
    return fn(router);
  } finally {
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name];
      else process.env[name] = before[index];
    });
  }
}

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

test("inferGradeFromClassName suy luận đúng khối từ tên lớp", () => {
  assert.equal(defaults.inferGradeFromClassName("8A1"), "Lớp 8");
  assert.equal(defaults.inferGradeFromClassName("10C2"), "Lớp 10");
  assert.equal(defaults.inferGradeFromClassName("Lớp 4B"), "Lớp 4");
  assert.equal(defaults.inferGradeFromClassName("5/1"), "Lớp 5");
  assert.equal(defaults.inferGradeFromClassName("Toán nâng cao"), "");
});

test("resolveTeachingDefaultsWithClasses đồng bộ lại tên lớp/khối mới nhất và gỡ lớp đã bị xóa", () => {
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

  const stale = defaults.resolveTeachingDefaultsWithClasses(
    {
      defaultGrade: "Lớp 7",
      defaultClassId: "cls-deleted",
      defaultClassName: "7A2",
      defaultSubject: "Toán",
    },
    [{ id: "cls-8a1", name: "8A1", grade: "Lớp 8" }]
  );
  assert.equal(stale.defaultClassId, "");
  assert.equal(stale.defaultClassName, "");
  assert.equal(stale.defaultGrade, "");
});

test("getGradeOptionsForMatrix khóa đúng khối theo danh sách lớp đã tạo và không lẫn môn Tiểu học vào THCS/THPT", () => {
  const oneClass = [{ id: "cls-8a1", name: "8A1", grade: "Lớp 8" }];
  const locked = defaults.getGradeOptionsForMatrix("cv7991", oneClass, "");
  assert.equal(locked.restrictedToClasses, true);
  assert.deepEqual(locked.grades, ["Lớp 8"]);

  // Đề cũ lưu Lớp 7 vẫn giữ giá trị cũ bên cạnh Lớp 8 để không mất dữ liệu
  const withSaved = defaults.getGradeOptionsForMatrix("cv7991", oneClass, "Lớp 7");
  assert.equal(withSaved.restrictedToClasses, true);
  assert.deepEqual(withSaved.grades, ["Lớp 7", "Lớp 8"]);

  // Khi chưa tạo lớp nào -> fallback đủ Lớp 1–5 cho Tiểu học
  const primaryFallback = defaults.getGradeOptionsForMatrix("tt27", [], "");
  assert.equal(primaryFallback.restrictedToClasses, false);
  assert.deepEqual(primaryFallback.grades, [
    "Lớp 1",
    "Lớp 2",
    "Lớp 3",
    "Lớp 4",
    "Lớp 5",
  ]);

  // Khi giáo viên tạo cả lớp Tiểu học (3/2) và THCS (8A1) -> hiện đủ khối của các lớp đã tạo để chuyển qua lại
  const multiStage = [
    { id: "cls-3", name: "3/2", grade: "Lớp 3" },
    { id: "cls-8", name: "8A1", grade: "Lớp 8" },
  ];
  assert.deepEqual(
    defaults.getGradeOptionsForMatrix("cv7991", multiStage, "Lớp 8").grades,
    ["Lớp 3", "Lớp 8"]
  );

  const secSubjects = defaults.getSubjectOptionsForMatrix("cv7991", "Lớp 8", "");
  assert.ok(secSubjects.includes("Toán"));
  assert.ok(!secSubjects.some((s) => s.includes("Tiểu học")));
});

test("applyGradeOrClassSelectionToDraft tự chuyển chuẩn Ma trận TT 27 <-> CV 7991 khi đổi sang lớp cấp học khác", () => {
  const classes = [
    { id: "cls-3", name: "3/2", grade: "Lớp 3" },
    { id: "cls-8", name: "8A1", grade: "Lớp 8" },
  ];

  // Đang ở Ma trận THCS (Lớp 8, CV 7991, môn Vật lí) -> chọn lớp 3/2 (Lớp 3 Tiểu học)
  const thcsDraft = defaults.createDraftForClass(classes[1], {
    defaultGrade: "Lớp 8",
    defaultClassId: "cls-8",
    defaultClassName: "8A1",
    defaultSubject: "Vật lí",
  });
  assert.equal(thcsDraft.matrix.standard, "cv7991");

  const switchedToPrimary = defaults.applyGradeOrClassSelectionToDraft(
    thcsDraft,
    { selectedClass: classes[0] },
    classes
  );
  assert.equal(switchedToPrimary.matrix.standard, "tt27");
  assert.equal(switchedToPrimary.grade, "Lớp 3");
  assert.equal(switchedToPrimary.durationMinutes, 40);
  assert.equal(switchedToPrimary.subject, ""); // Vật lí không phải môn Tiểu học -> tự xóa tránh lệch
  assert.deepEqual(switchedToPrimary.matrix.linkedClass, {
    id: "cls-3",
    name: "3/2",
  });
  assert.equal(switchedToPrimary.matrix.documentProfile.orientation, "portrait");

  // Đổi ngược từ Lớp 3 (TT 27) về Khối Lớp 8 -> tự chuyển về CV 7991 và tự gắn lớp 8A1
  const switchedBack = defaults.applyGradeOrClassSelectionToDraft(
    { ...switchedToPrimary, subject: "Toán" },
    { grade: "Lớp 8" },
    classes
  );
  assert.equal(switchedBack.matrix.standard, "cv7991");
  assert.equal(switchedBack.grade, "Lớp 8");
  assert.equal(switchedBack.subject, "Toán"); // Toán hợp lệ cả 2 cấp -> giữ nguyên
  assert.equal(switchedBack.durationMinutes, 45);
  assert.deepEqual(switchedBack.matrix.linkedClass, {
    id: "cls-8",
    name: "8A1",
  });
  assert.equal(switchedBack.matrix.documentProfile.orientation, "landscape");

  // Nếu giáo viên đã gõ nội dung chủ đề -> chuyển cấp vẫn giữ nguyên nội dung đã gõ
  const filledDraft = structuredClone(thcsDraft);
  filledDraft.matrix.topics[0].topic = "Chủ đề đã soạn";
  const preservedSwitch = defaults.applyGradeOrClassSelectionToDraft(
    filledDraft,
    { selectedClass: classes[0] },
    classes
  );
  assert.equal(preservedSwitch.matrix.standard, "tt27");
  assert.equal(preservedSwitch.matrix.topics[0].topic, "Chủ đề đã soạn");
});

test("createDraftForClass và normalizeLoadedMatrix giữ trọn vẹn thông tin lớp liên kết", () => {
  const draft = defaults.createDraftForClass(
    { id: "cls-8a1", name: "8A1", grade: "Lớp 8" },
    {
      defaultGrade: "Lớp 8",
      defaultClassId: "cls-8a1",
      defaultClassName: "8A1",
      defaultSubject: "Toán",
    }
  );
  assert.equal(draft.grade, "Lớp 8");
  assert.equal(draft.subject, "Toán");
  assert.equal(draft.title, "Đề kiểm tra Toán — Lớp 8A1");
  assert.deepEqual(draft.matrix.linkedClass, { id: "cls-8a1", name: "8A1" });

  const reloaded = normalizeLoadedMatrix(
    JSON.parse(JSON.stringify(draft.matrix)),
    "cv7991"
  );
  assert.deepEqual(reloaded.linkedClass, { id: "cls-8a1", name: "8A1" });

  const plainReloaded = normalizeLoadedMatrix(
    JSON.parse(JSON.stringify(createPresetMatrix("cv7991"))),
    "cv7991"
  );
  assert.equal("linkedClass" in plainReloaded, false);
});

test("applyTeachingDefaultsToDraft tự điền Khối, Lớp, Môn, Tiêu đề khi cùng cấp học và bỏ qua khi lệch cấp", () => {
  const teacherTHCS = {
    defaultGrade: "Lớp 8",
    defaultClassId: "cls-1",
    defaultClassName: "8A1",
    defaultSubject: "Toán",
  };

  const draft7991 = defaults.applyTeachingDefaultsToDraft(
    createFormDraft("cv7991"),
    teacherTHCS
  );
  assert.equal(draft7991.grade, "Lớp 8");
  assert.equal(draft7991.subject, "Toán");
  assert.equal(draft7991.title, "Đề kiểm tra Toán — Lớp 8A1");
  assert.deepEqual(draft7991.matrix.linkedClass, { id: "cls-1", name: "8A1" });

  const draftTT27 = defaults.applyTeachingDefaultsToDraft(
    createFormDraft("tt27"),
    teacherTHCS
  );
  assert.equal(draftTT27.grade, "");
  assert.equal(draftTT27.subject, "Toán");
  assert.equal(draftTT27.title, "Đề kiểm tra Toán");
  assert.equal(draftTT27.matrix.linkedClass, undefined);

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
  assert.equal(crossDraft.matrix.linkedClass, undefined);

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
  assert.deepEqual(matchedPrimary.matrix.linkedClass, { name: "4B" });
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

test("ProfileForm khóa chặt Khối & Lớp theo đúng lớp đã tạo (không cho nhập lớp ảo)", () => {
  withFakeRouterAndSupabase((router) => {
    const html = renderToStaticMarkup(
      React.createElement(
        routerContext.AppRouterContext.Provider,
        { value: router },
        React.createElement(ProfileForm, {
          userId: "user-1",
          initialFullName: "Thầy Nhân",
          initialSchoolName: "THCS Nguyễn Du",
          email: "gv@example.com",
          initialDefaults: {
            defaultGrade: "Lớp 8",
            defaultClassId: "cls-8a1",
            defaultClassName: "8A1",
            defaultSubject: "Toán",
          },
          classes: [{ id: "cls-8a1", name: "8A1", grade: "Lớp 8" }],
        })
      )
    );
    assert.ok(html.includes('<option value="Lớp 8" selected="">Lớp 8</option>'));
    assert.ok(!html.includes('value="Lớp 7"'));
    assert.ok(!html.includes('value="Lớp 12"'));
    assert.ok(
      html.includes('<option value="cls-8a1" selected="">8A1 (Lớp 8)</option>')
    );
    assert.ok(!html.includes("Nhập tên lớp khác"));
    // Hồ sơ đã lưu -> các ô đều khóa disabled và hiện nút "Cập nhật thông tin"
    assert.match(html, /<input[^>]*id="profile-fullname"[^>]*disabled=""/);
    assert.match(html, /<input[^>]*id="profile-school"[^>]*disabled=""/);
    assert.match(html, /<select[^>]*id="profile-grade"[^>]*disabled=""/);
    assert.match(html, /<select[^>]*id="profile-class"[^>]*disabled=""/);
    assert.match(html, /<select[^>]*id="profile-subject"[^>]*disabled=""/);
    assert.ok(html.includes("Cập nhật thông tin"));
    assert.ok(!html.includes("Lưu thông tin"));

    // Nếu còn thiếu tên trường (kể cả đã chọn Khối/Môn) -> vẫn mở sẵn để gõ ngay khi bấm "Thiếu tên trường"
    const htmlMissingSchool = renderToStaticMarkup(
      React.createElement(
        routerContext.AppRouterContext.Provider,
        { value: router },
        React.createElement(ProfileForm, {
          userId: "user-2",
          initialFullName: "GV Mới",
          initialSchoolName: "",
          email: "new@example.com",
          initialDefaults: {
            defaultGrade: "Lớp 5",
            defaultClassId: "",
            defaultClassName: "",
            defaultSubject: "Toán",
          },
          classes: [],
        })
      )
    );
    assert.doesNotMatch(
      htmlMissingSchool,
      /<input[^>]*id="profile-school"[^>]*disabled=""/
    );
    assert.ok(htmlMissingSchool.includes("Lưu thông tin"));
  });
});

test("StandardQuickRefCard hiển thị đúng bảng tra cứu theo cấp học TT 27 / CV 7991", () => {
  const htmlTT27 = renderToStaticMarkup(
    React.createElement(StandardQuickRefCard, { initialStandard: "tt27" })
  );
  assert.ok(htmlTT27.includes("Thông tư 27"));
  assert.ok(htmlTT27.includes("Mức 1"));

  const html7991 = renderToStaticMarkup(
    React.createElement(StandardQuickRefCard, { initialStandard: "cv7991" })
  );
  assert.ok(html7991.includes("I.1 Trắc nghiệm A/B/C/D"));
  assert.ok(html7991.includes("Thang điểm lũy tiến"));
});

test("MatrixQuickEditor khi mới tạo 1 lớp 8A1 chỉ hiện đúng Khối 8 và Lớp 8A1, không hiện các khối khác", () => {
  const oneClass = [{ id: "cls-8a1", name: "8A1", grade: "Lớp 8" }];
  const draft = defaults.createDraftForClass(oneClass[0], {
    defaultGrade: "Lớp 8",
    defaultClassId: "cls-8a1",
    defaultClassName: "8A1",
    defaultSubject: "Toán",
  });
  const html = renderToStaticMarkup(
    React.createElement(MatrixQuickEditor, {
      draft,
      issues: [],
      onChange() {},
      onAdvanced() {},
      schoolName: "THCS Nguyễn Du",
      teacherName: "Thầy Nhân",
      classes: oneClass,
      onEditTeacherInfo() {},
    })
  );
  assert.ok(html.includes("<option selected=\"\">Lớp 8</option>"));
  assert.ok(!html.includes("<option>Lớp 6</option>"));
  assert.ok(!html.includes("<option>Lớp 7</option>"));
  assert.ok(!html.includes("<option>Lớp 9</option>"));
  assert.ok(!html.includes("Khoa học (Tiểu học)"));
  assert.ok(html.includes("Lớp áp dụng"));
  assert.ok(html.includes("8A1 (Lớp 8)"));
  assert.ok(html.includes("Sửa Trường / GV"));
});

test("MatrixStart hiển thị hồ sơ đang liên kết và chỉ hiện khối của lớp đã tạo trong form dựng cấu trúc", () => {
  const html = renderToStaticMarkup(
    React.createElement(MatrixStart, {
      onStart() {},
      onAdvanced() {},
      classes: [{ id: "cls-1", name: "8A1", grade: "Lớp 8" }],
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
  assert.ok(!html.includes("<option>Lớp 1</option>"));
  assert.ok(html.includes('<option selected="">Ngữ văn</option>'));
});

test("MatrixBuilder dùng mặc định và danh sách lớp đã tạo cho nháp mới nhưng giữ nguyên đề đã lưu", () => {
  withFakeRouterAndSupabase((router) => {
    const teacherDefaults = {
      defaultGrade: "Lớp 8",
      defaultClassId: "cls-1",
      defaultClassName: "8A1",
      defaultSubject: "Toán",
    };
    const oneClass = [{ id: "cls-1", name: "8A1", grade: "Lớp 8" }];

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
          classes: oneClass,
          teachingDefaults: teacherDefaults,
        })
      )
    );
    assert.ok(htmlNew.includes('value="Đề kiểm tra Toán — Lớp 8A1"'));
    assert.ok(htmlNew.includes('<option value="Toán" selected="">'));
    assert.ok(htmlNew.includes('<option value="Lớp 8" selected="">'));
    assert.ok(!htmlNew.includes('<option value="Lớp 6">'));
    assert.ok(htmlNew.includes("Lớp áp dụng"));
    assert.ok(htmlNew.includes("Lớp liên kết: 8A1"));
    assert.ok(htmlNew.includes("Trường &amp; GV"));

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
          classes: oneClass,
          teachingDefaults: teacherDefaults,
        })
      )
    );
    assert.ok(htmlSaved.includes('value="Kiểm tra Văn 9"'));
    assert.ok(htmlSaved.includes('<option value="Ngữ văn" selected="">'));
    assert.ok(htmlSaved.includes('<option value="Lớp 9" selected="">'));
    assert.ok(!htmlSaved.includes("Lớp liên kết: 8A1"));
  });
});

test("ExamsList hiển thị nhãn Lớp áp dụng và bộ lọc theo lớp", () => {
  withFakeRouterAndSupabase(() => {
    const html = renderToStaticMarkup(
      React.createElement(ExamsList, {
        classes: [{ id: "cls-8a1", name: "8A1", grade: "Lớp 8" }],
        initialExams: [
          {
            id: "ex-1",
            title: "Kiểm tra Giữa kỳ I — Toán 8A1",
            subject: "Toán",
            grade: "Lớp 8",
            standard_type: "cv7991",
            duration_minutes: 45,
            total_points: 10,
            updated_at: "2026-12-13T10:00:00Z",
            linked_class_id: "cls-8a1",
            linked_class_name: "8A1",
            question_count: 12,
          },
        ],
      })
    );
    assert.ok(html.includes('aria-label="Lọc hồ sơ theo lớp"'));
    assert.ok(html.includes("Lớp 8A1 (Lớp 8)"));
    assert.ok(html.includes("Lớp 8A1"));
    assert.ok(html.includes("12 câu hỏi"));
  });
});
