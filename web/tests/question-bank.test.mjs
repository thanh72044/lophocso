import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import routerContext from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { loadTypeScript } from "./load-typescript.mjs";

const qLib = loadTypeScript("src/lib/exams/questions.ts");
const { createPresetMatrix } = loadTypeScript("src/lib/exams/matrix.ts");
const { extractJsonPayload } = loadTypeScript("src/lib/ai/gemini.ts");
const { MathText, parseMathSegments } = loadTypeScript(
  "src/components/exams/MathText.tsx"
);
const { QuestionBankWorkspace } = loadTypeScript(
  "src/components/exams/QuestionBankWorkspace.tsx"
);
const { QuestionEditorModal } = loadTypeScript(
  "src/components/exams/QuestionEditorModal.tsx"
);

test("normalizeAnswerData và validateQuestionDraft chuẩn hóa & kiểm tra đủ 4 dạng câu hỏi", () => {
  const mc = qLib.normalizeAnswerData("multiple_choice", {
    options: [" 2 ", " 3 ", " 4 ", " 5 "],
    correctIndex: 2,
  });
  assert.deepEqual(mc, { options: ["2", "3", "4", "5"], correctIndex: 2 });
  assert.equal(
    qLib.validateQuestionDraft({
      topic: "Đại số",
      question_type: "multiple_choice",
      cognitive_level: "nhan_biet",
      points: 0.25,
      content: "Tính $2 + 2$?",
      answer_data: mc,
      explanation: "",
    }),
    null
  );

  // Thiếu 1 phương án -> báo lỗi
  assert.ok(
    qLib.validateQuestionDraft({
      topic: "Đại số",
      question_type: "multiple_choice",
      cognitive_level: "nhan_biet",
      points: 0.25,
      content: "Tính $2 + 2$?",
      answer_data: { options: ["2", "3", "", "5"], correctIndex: 0 },
      explanation: "",
    })
  );

  // Đúng/Sai 4 nhận định
  const tf = qLib.normalizeAnswerData("true_false_4", {
    statements: [
      { text: "Ý a", isTrue: true },
      { text: "Ý b", isTrue: false },
      { text: "Ý c", isTrue: true },
      { text: "Ý d", isTrue: false },
    ],
  });
  assert.equal(tf.statements.length, 4);
  assert.equal(
    qLib.validateQuestionDraft({
      topic: "Hình học",
      question_type: "true_false_4",
      cognitive_level: "thong_hieu",
      points: 1,
      content: "Xét các khẳng định sau:",
      answer_data: tf,
      explanation: "",
    }),
    null
  );

  // Trả lời ngắn
  assert.ok(
    qLib.validateQuestionDraft({
      topic: "Số học",
      question_type: "short_answer",
      cognitive_level: "van_dung",
      points: 0.5,
      content: "Tìm x biết $2x = 10$",
      answer_data: { answer: "", acceptVariants: [] },
      explanation: "",
    })
  );

  // Tự luận
  assert.equal(
    qLib.validateQuestionDraft({
      topic: "Tự luận",
      question_type: "essay",
      cognitive_level: "van_dung",
      points: 1.5,
      content: "Chứng minh tứ giác là hình bình hành.",
      answer_data: { rubric: "Chứng minh đủ 2 cặp cạnh song song: 1,5 điểm." },
      explanation: "",
    }),
    null
  );
});

test("buildMatrixQuestionTargets và calculateQuestionBankStats tính đúng câu còn thiếu so với Ma trận", () => {
  const matrix = createPresetMatrix("cv7991");
  const targets = qLib.buildMatrixQuestionTargets(matrix);
  assert.equal(targets.length, 21);

  const existing = [
    qLib.normalizeQuestionRow({
      id: "q-1",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: matrix.topics[0].topic,
      question_type: "multiple_choice",
      cognitive_level: "nhan_biet",
      points: 0.25,
      content: "Câu 1 mẫu",
      answer_data: { options: ["1", "2", "3", "4"], correctIndex: 0 },
    }),
    qLib.normalizeQuestionRow({
      id: "q-2",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: matrix.topics[0].topic,
      question_type: "essay",
      cognitive_level: "van_dung",
      points: 1,
      content: "Câu tự luận mẫu",
      answer_data: { rubric: "Hướng dẫn chấm" },
    }),
  ];

  const stats = qLib.calculateQuestionBankStats(existing, matrix);
  assert.equal(stats.totalExisting, 2);
  assert.equal(stats.totalTarget, 21);
  assert.equal(stats.missingSlots.length, 19);
  assert.equal(stats.totalPointsExisting, 1.25);
  assert.equal(stats.totalPointsTarget, 10);
});

test("MathText render KaTeX cho công thức và escape an toàn thẻ HTML thường", () => {
  const segments = parseMathSegments("Giải $x^2 = 4$ và $$\\frac{1}{2}$$");
  assert.equal(segments.length, 4);
  assert.equal(segments[1].kind, "inline");
  assert.equal(segments[3].kind, "display");

  const html = renderToStaticMarkup(
    React.createElement(MathText, {
      text: "Tính $x^2 + 1$ không chạy <script>alert(1)</script>",
    })
  );
  assert.ok(html.includes("katex"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>"));
});

test("extractJsonPayload bóc tách JSON chuẩn kể cả khi bọc markdown fence hoặc chứa LaTeX 1 gạch chéo", () => {
  assert.deepEqual(extractJsonPayload('[{"a":1}]'), [{ a: 1 }]);
  assert.deepEqual(extractJsonPayload('```json\n{"ok":true}\n```'), {
    ok: true,
  });
  assert.deepEqual(extractJsonPayload('Kết quả:\n[{"x":2}]\nHết.'), [
    { x: 2 },
  ]);
  const latexRaw =
    '[{"content":"Tính $3x \\cdot 2x^2 + \\sqrt{4} + \\frac{1}{2}$"}]';
  const parsed = extractJsonPayload(latexRaw);
  assert.equal(
    parsed[0].content,
    "Tính $3x \\cdot 2x^2 + \\sqrt{4} + \\frac{1}{2}$"
  );
});

test("QuestionBankWorkspace hiển thị tiến độ Ma trận, 4 dạng câu hỏi với KaTeX và nút AI đổi số", () => {
  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
  const before = names.map((name) => process.env[name]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://qbank-test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "qbank-test-anon-key";
  const router = {
    back() {},
    forward() {},
    refresh() {},
    push() {},
    replace() {},
    prefetch() {},
  };
  try {
    const matrix = createPresetMatrix("cv7991");
    const html = renderToStaticMarkup(
      React.createElement(
        routerContext.AppRouterContext.Provider,
        { value: router },
        React.createElement(QuestionBankWorkspace, {
          userId: "user-1",
          isAdmin: true,
          initialAiCredits: 9999,
          exam: {
            id: "ex-1",
            title: "Kiểm tra Toán 8A1",
            subject: "Toán",
            grade: "Lớp 8",
            durationMinutes: 45,
            linkedClassName: "8A1",
            matrix,
          },
          initialQuestions: [
            qLib.normalizeQuestionRow({
              id: "q-mc",
              exam_id: "ex-1",
              user_id: "user-1",
              topic: "Đa thức",
              question_type: "multiple_choice",
              cognitive_level: "nhan_biet",
              points: 0.25,
              content: "Giá trị của $2^3$ là:",
              answer_data: {
                options: ["6", "8", "9", "12"],
                correctIndex: 1,
              },
              explanation: "Ta có $2^3 = 8$.",
              sort_order: 1,
            }),
            qLib.normalizeQuestionRow({
              id: "q-tf",
              exam_id: "ex-1",
              user_id: "user-1",
              topic: "Hình học",
              question_type: "true_false_4",
              cognitive_level: "thong_hieu",
              points: 1,
              content: "Xét hình chữ nhật ABCD:",
              answer_data: {
                statements: [
                  { text: "Hai đường chéo bằng nhau", isTrue: true },
                  { text: "Bốn cạnh luôn bằng nhau", isTrue: false },
                  { text: "Có bốn góc vuông", isTrue: true },
                  { text: "Hai đường chéo luôn vuông góc", isTrue: false },
                ],
              },
              sort_order: 2,
            }),
          ],
        })
      )
    );
    assert.ok(html.includes("Kiểm tra Toán 8A1"));
    assert.ok(html.includes("Lớp 8A1"));
    assert.ok(html.includes("AI sinh câu theo Ma trận"));
    assert.ok(html.includes("Đổi số"));
    assert.ok(html.includes("Tạo câu tương tự"));
    assert.ok(html.includes("katex"));
    assert.ok(html.includes("Hai đường chéo bằng nhau"));
  } finally {
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name];
      else process.env[name] = before[index];
    });
  }
});

test("sanitizeQuestionImageUrl và normalizeAnswerData bảo vệ hình ảnh đính kèm câu hỏi an toàn", () => {
  const samplePng =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

  assert.equal(qLib.sanitizeQuestionImageUrl(samplePng), samplePng);
  assert.equal(
    qLib.sanitizeQuestionImageUrl("https://cdn.example.com/hinh-1.png"),
    "https://cdn.example.com/hinh-1.png"
  );
  // Chặn SVG, javascript:, http thường và chuỗi vượt giới hạn
  assert.equal(
    qLib.sanitizeQuestionImageUrl("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="),
    undefined
  );
  assert.equal(
    qLib.sanitizeQuestionImageUrl("javascript:alert(1)"),
    undefined
  );
  assert.equal(
    qLib.sanitizeQuestionImageUrl("http://example.com/insecure.png"),
    undefined
  );
  assert.equal(
    qLib.sanitizeQuestionImageUrl(`data:image/png;base64,${"A".repeat(650000)}`),
    undefined
  );

  const mcWithImg = qLib.normalizeAnswerData("multiple_choice", {
    options: ["A", "B", "C", "D"],
    correctIndex: 0,
    imageUrl: samplePng,
    imageCaption: "  Hình 1: Tam giác ABC vuông tại A  ",
  });
  assert.equal(mcWithImg.imageUrl, samplePng);
  assert.equal(mcWithImg.imageCaption, "Hình 1: Tam giác ABC vuông tại A");

  // Không có ảnh -> không thêm khóa thừa imageUrl/imageCaption
  const mcWithoutImg = qLib.normalizeAnswerData("multiple_choice", {
    options: ["A", "B", "C", "D"],
    correctIndex: 1,
    imageCaption: "Chú thích mồ côi",
  });
  assert.equal("imageUrl" in mcWithoutImg, false);
  assert.equal("imageCaption" in mcWithoutImg, false);
});

test("QuestionEditorModal và QuestionBankWorkspace hiển thị khung thêm ảnh và hình minh họa câu hỏi", () => {
  const samplePng =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const modalHtml = renderToStaticMarkup(
    React.createElement(QuestionEditorModal, {
      mode: "create",
      standard: "cv7991",
      topicOptions: ["Hình học"],
      defaultPointsByType: {
        multiple_choice: 0.25,
        true_false_4: 1,
        short_answer: 0.5,
        essay: 1,
      },
      initialDraft: {
        topic: "Hình học",
        question_type: "multiple_choice",
        cognitive_level: "nhan_biet",
        points: 0.25,
        content: "Quan sát hình vẽ sau:",
        answer_data: {
          options: ["1", "2", "3", "4"],
          correctIndex: 0,
          imageUrl: samplePng,
          imageCaption: "Hình 1: Đồ thị hàm số",
        },
        explanation: "",
      },
      saving: false,
      onCancel() {},
      async onSubmit() {},
    })
  );
  assert.ok(modalHtml.includes("Hình ảnh minh họa (tùy chọn)"));
  assert.ok(modalHtml.includes("Ctrl + V"));
  assert.ok(modalHtml.includes(samplePng));
  assert.ok(modalHtml.includes("Hình 1: Đồ thị hàm số"));
  assert.ok(modalHtml.includes("Xóa ảnh"));
  assert.ok(!modalHtml.includes("Tạo ảnh bằng AI"));

  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
  const before = names.map((name) => process.env[name]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://qbank-img.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "qbank-img-anon-key";
  const router = {
    back() {},
    forward() {},
    refresh() {},
    push() {},
    replace() {},
    prefetch() {},
  };
  try {
    const matrix = createPresetMatrix("cv7991");
    const wsHtml = renderToStaticMarkup(
      React.createElement(
        routerContext.AppRouterContext.Provider,
        { value: router },
        React.createElement(QuestionBankWorkspace, {
          userId: "user-1",
          isAdmin: false,
          initialAiCredits: 5,
          exam: {
            id: "ex-img",
            title: "Đề Hình học 8",
            subject: "Toán",
            grade: "Lớp 8",
            durationMinutes: 45,
            linkedClassName: "8A1",
            matrix,
          },
          initialQuestions: [
            qLib.normalizeQuestionRow({
              id: "q-img-1",
              exam_id: "ex-img",
              user_id: "user-1",
              topic: "Hình học",
              question_type: "multiple_choice",
              cognitive_level: "nhan_biet",
              points: 0.25,
              content: "Dựa vào hình vẽ, tính độ dài cạnh BC:",
              answer_data: {
                options: ["3 cm", "4 cm", "5 cm", "6 cm"],
                correctIndex: 2,
                imageUrl: samplePng,
                imageCaption: "Hình 1: Tam giác vuông ABC",
              },
              sort_order: 1,
            }),
          ],
        })
      )
    );
    assert.ok(wsHtml.includes(samplePng));
    assert.ok(wsHtml.includes("Hình 1: Tam giác vuông ABC"));
  } finally {
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name];
      else process.env[name] = before[index];
    });
  }
});

