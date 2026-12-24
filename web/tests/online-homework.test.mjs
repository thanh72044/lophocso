import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ExcelJS from "exceljs";
import { loadTypeScript } from "./load-typescript.mjs";

const hwLib = loadTypeScript("src/lib/exams/onlineHomework.ts");
const { normalizeQuestionRow } = loadTypeScript("src/lib/exams/questions.ts");
const { StudentOnlineTest } = loadTypeScript(
  "src/components/test/StudentOnlineTest.tsx"
);
const { OnlineHomeworkDashboard } = loadTypeScript(
  "src/components/exams/OnlineHomeworkDashboard.tsx"
);

function makeSampleQuestions() {
  return [
    normalizeQuestionRow({
      id: "q-1",
      exam_id: "ex-hw",
      user_id: "u-1",
      topic: "Đại số",
      question_type: "multiple_choice",
      cognitive_level: "nhan_biet",
      points: 2,
      content: "Nghiệm của phương trình $2x = 8$ là:",
      answer_data: { options: ["2", "4", "6", "8"], correctIndex: 1 },
      explanation: "Chia hai vế cho 2 ta được x = 4.",
      sort_order: 1,
    }),
    normalizeQuestionRow({
      id: "q-2",
      exam_id: "ex-hw",
      user_id: "u-1",
      topic: "Hình học",
      question_type: "true_false_4",
      cognitive_level: "thong_hieu",
      points: 4,
      content: "Xét các khẳng định về hình chữ nhật:",
      answer_data: {
        statements: [
          { text: "Có 4 góc vuông", isTrue: true },
          { text: "Hai đường chéo vuông góc", isTrue: false },
          { text: "Hai đường chéo bằng nhau", isTrue: true },
          { text: "Các cạnh luôn bằng nhau", isTrue: false },
        ],
      },
      explanation: "Hình chữ nhật có 4 góc vuông và 2 đường chéo bằng nhau.",
      sort_order: 2,
    }),
    normalizeQuestionRow({
      id: "q-3",
      exam_id: "ex-hw",
      user_id: "u-1",
      topic: "Số học",
      question_type: "short_answer",
      cognitive_level: "van_dung",
      points: 4,
      content: "Giá trị của $\\frac{5}{2}$ dưới dạng số thập phân là:",
      answer_data: { answer: "2,5", acceptVariants: ["2.5"] },
      explanation: "5 : 2 = 2,5",
      sort_order: 3,
    }),
    normalizeQuestionRow({
      id: "q-4",
      exam_id: "ex-hw",
      user_id: "u-1",
      topic: "Tự luận",
      question_type: "essay",
      cognitive_level: "van_dung",
      points: 2,
      content: "Trình bày cách chứng minh tam giác cân.",
      answer_data: { rubric: "Chứng minh 2 cạnh bằng nhau: 2đ" },
      sort_order: 4,
    }),
  ];
}

test("extractOnlineHomeworkSettings & mergeOnlineHomeworkSettingsIntoMatrixJson bảo toàn dữ liệu ma trận gốc", () => {
  const originalMatrix = {
    standard: "cv7991",
    topics: [{ topic: "Đại số" }],
  };

  const defaults = hwLib.extractOnlineHomeworkSettings(originalMatrix, 30);
  assert.equal(defaults.durationMinutes, 30);
  assert.equal(defaults.deadlineAt, null);
  assert.equal(defaults.showReviewAfterSubmit, true);
  assert.equal(defaults.instructions, "");

  const merged = hwLib.mergeOnlineHomeworkSettingsIntoMatrixJson(
    originalMatrix,
    {
      durationMinutes: 45,
      deadlineAt: "2026-12-31T14:00:00.000Z",
      showReviewAfterSubmit: false,
      instructions: "Làm bài nghiêm túc!",
    }
  );
  assert.equal(merged.standard, "cv7991");
  assert.equal(Array.isArray(merged.topics), true);

  const extracted = hwLib.extractOnlineHomeworkSettings(merged, 30);
  assert.equal(extracted.durationMinutes, 45);
  assert.equal(extracted.deadlineAt, "2026-12-31T14:00:00.000Z");
  assert.equal(extracted.showReviewAfterSubmit, false);
  assert.equal(extracted.instructions, "Làm bài nghiêm túc!");
});

test("isHomeworkDeadlinePassed kiểm tra hạn nộp và biên độ trễ mạng chính xác", () => {
  const deadline = "2026-12-25T10:00:00.000Z";
  const deadlineMs = Date.parse(deadline);

  assert.equal(hwLib.isHomeworkDeadlinePassed(null, deadlineMs + 99999), false);
  assert.equal(hwLib.isHomeworkDeadlinePassed(deadline, deadlineMs - 1000), false);
  assert.equal(hwLib.isHomeworkDeadlinePassed(deadline, deadlineMs + 1000), true);
  // Có biên độ 60s độ trễ mạng
  assert.equal(
    hwLib.isHomeworkDeadlinePassed(deadline, deadlineMs + 30_000, 60),
    false
  );
  assert.equal(
    hwLib.isHomeworkDeadlinePassed(deadline, deadlineMs + 65_000, 60),
    true
  );
});

test("sanitizeHomeworkQuestionsForStudent xóa sạch đáp án, biểu điểm và lời giải nhưng giữ câu tự luận", () => {
  const questions = makeSampleQuestions();
  const safe = hwLib.sanitizeHomeworkQuestionsForStudent(questions);

  assert.equal(safe.length, 4);
  const serialized = JSON.stringify(safe);
  assert.equal(serialized.includes("correctIndex"), false);
  assert.equal(serialized.includes("isTrue"), false);
  assert.equal(serialized.includes("acceptVariants"), false);
  assert.equal(serialized.includes("Biểu điểm"), false);
  assert.equal(serialized.includes("rubric"), false);
  assert.equal(serialized.includes("explanation"), false);
  assert.equal(safe[3].question_type, "essay");
});

test("gradeHomeworkSubmission chấm đúng cả 3 dạng tự chấm (gồm lũy tiến CV 7991) và lưu bài tự luận", () => {
  const questions = makeSampleQuestions();

  // Học sinh A đúng hoàn toàn 3 câu tự chấm -> 10.0 điểm
  const perfect = hwLib.gradeHomeworkSubmission({
    questions,
    trueFalseScoring: "progressive",
    durationSeconds: 320,
    submittedAnswers: {
      "q-1": { type: "multiple_choice", selectedIndex: 1 },
      "q-2": { type: "true_false_4", choices: [true, false, true, false] },
      "q-3": { type: "short_answer", text: "2.5" },
    },
    essayResponses: {
      "q-4": "Xét tam giác ABC có AB = AC nên cân tại A.",
    },
  });

  assert.equal(perfect.score, 10);
  assert.equal(perfect.blob.correctCount, 3);
  assert.equal(perfect.blob.totalGradable, 3);
  assert.equal(
    perfect.blob.essayResponses["q-4"],
    "Xét tam giác ABC có AB = AC nên cân tại A."
  );
  assert.equal(perfect.reviewItems.length, 3);

  // Học sinh B: đúng câu 1 (2đ), đúng 2/4 ý câu 2 lũy tiến 0.25 -> 1đ, sai câu 3 (0đ) -> 3 / 10 điểm
  const partial = hwLib.gradeHomeworkSubmission({
    questions,
    trueFalseScoring: "progressive",
    durationSeconds: 410,
    submittedAnswers: {
      "q-1": { type: "multiple_choice", selectedIndex: 1 },
      "q-2": { type: "true_false_4", choices: [true, false, false, true] },
      "q-3": { type: "short_answer", text: "99" },
    },
  });

  assert.equal(partial.score, 3);
  assert.equal(partial.blob.correctCount, 1);
  assert.equal(partial.blob.answers["q-2"].accuracy, 0.25);
});

test("buildHomeworkAnalytics tính chuẩn điểm TB, tỷ lệ đạt và xếp hạng Top câu sai nhiều nhất", () => {
  const questions = makeSampleQuestions();

  const sub1 = hwLib.gradeHomeworkSubmission({
    questions,
    trueFalseScoring: "progressive",
    submittedAnswers: {
      "q-1": { type: "multiple_choice", selectedIndex: 1 }, // đúng
      "q-2": { type: "true_false_4", choices: [true, false, true, false] }, // đúng
      "q-3": { type: "short_answer", text: "9" }, // sai
    },
  });
  const sub2 = hwLib.gradeHomeworkSubmission({
    questions,
    trueFalseScoring: "progressive",
    submittedAnswers: {
      "q-1": { type: "multiple_choice", selectedIndex: 1 }, // đúng
      "q-2": { type: "true_false_4", choices: [false, true, false, true] }, // sai
      "q-3": { type: "short_answer", text: "0" }, // sai
    },
  });

  const analytics = hwLib.buildHomeworkAnalytics(questions, [
    {
      id: "s-1",
      student_name: "Nguyễn An",
      class_name: "8A1",
      score: sub1.score, // 6.0
      answers_json: sub1.blob,
      submitted_at: "2026-12-23T10:00:00.000Z",
    },
    {
      id: "s-2",
      student_name: "Trần Bình",
      class_name: "8A1",
      score: sub2.score, // 2.0
      answers_json: sub2.blob,
      submitted_at: "2026-12-23T10:05:00.000Z",
    },
  ]);

  assert.equal(analytics.totalSubmissions, 2);
  assert.equal(analytics.averageScore, 4);
  assert.equal(analytics.highestScore, 6);
  assert.equal(analytics.lowestScore, 2);
  assert.equal(analytics.passCount, 1);
  assert.equal(analytics.passRatePct, 50);

  // Câu 3 sai 2/2 (100%) đứng Top 1; Câu 2 sai 1/2 (50%) đứng Top 2; Câu 1 sai 0 không lọt topWrong
  assert.equal(analytics.topWrongQuestions.length, 2);
  assert.equal(analytics.topWrongQuestions[0].questionId, "q-3");
  assert.equal(analytics.topWrongQuestions[0].wrongRatePct, 100);
  assert.equal(analytics.topWrongQuestions[1].questionId, "q-2");
  assert.equal(analytics.topWrongQuestions[1].wrongRatePct, 50);
});

test("buildHomeworkExcelBuffer xuất file .xlsx hợp lệ gồm 2 sheet Bảng điểm chi tiết & Câu sai nhiều nhất", async () => {
  const questions = makeSampleQuestions();
  const graded = hwLib.gradeHomeworkSubmission({
    questions,
    trueFalseScoring: "progressive",
    durationSeconds: 185,
    submittedAnswers: {
      "q-1": { type: "multiple_choice", selectedIndex: 1 },
      "q-2": { type: "true_false_4", choices: [true, false, true, false] },
      "q-3": { type: "short_answer", text: "2,5" },
    },
  });

  const buffer = await hwLib.buildHomeworkExcelBuffer({
    examTitle: "Kiểm tra Giữa kì I Toán 8",
    subject: "Toán",
    grade: "Lớp 8",
    questions,
    submissions: [
      {
        id: "s-1",
        student_name: "Lê Minh Châu",
        class_name: "8A1",
        score: graded.score,
        answers_json: graded.blob,
        submitted_at: "2026-12-23T10:15:00.000Z",
      },
    ],
  });

  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 2000);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  assert.equal(wb.worksheets.length, 2);
  assert.equal(wb.worksheets[0].name, "Bảng điểm chi tiết");
  assert.equal(wb.worksheets[1].name, "Câu sai nhiều nhất");
  assert.equal(wb.worksheets[0].getRow(5).getCell(2).value, "Lê Minh Châu");
  assert.equal(wb.worksheets[0].getRow(5).getCell(4).value, 10);
});

test("SSR render StudentOnlineTest và OnlineHomeworkDashboard (kiểm tra khóa Excel gói Free vs Pro)", () => {
  const questions = makeSampleQuestions();
  const safe = hwLib.sanitizeHomeworkQuestionsForStudent(questions);

  const openHtml = renderToStaticMarkup(
    React.createElement(StudentOnlineTest, {
      state: "open",
      exam: {
        id: "ex-hw",
        title: "Đề kiểm tra Online Toán 8",
        subject: "Toán",
        grade: "Lớp 8",
        shareCode: "ab12cd34",
        durationMinutes: 45,
        deadlineAt: null,
        instructions: "Đọc kỹ đề trước khi chọn.",
        showReviewAfterSubmit: true,
      },
      questions: safe,
    })
  );
  assert.ok(openHtml.includes("Đề kiểm tra Online Toán 8"));
  assert.ok(openHtml.includes("Bắt đầu làm bài (45 phút)"));

  const closedHtml = renderToStaticMarkup(
    React.createElement(StudentOnlineTest, {
      state: "closed",
      exam: {
        id: "ex-hw",
        title: "Đề đang đóng",
        subject: "Toán",
        grade: "Lớp 8",
        shareCode: "ab12cd34",
        durationMinutes: 45,
        deadlineAt: null,
        instructions: "",
        showReviewAfterSubmit: true,
      },
      questions: [],
    })
  );
  assert.ok(closedHtml.includes("Bài thi hiện đang đóng"));

  const baseDashboardProps = {
    initialExam: {
      id: "ex-hw",
      title: "Đề Toán 8A1",
      subject: "Toán",
      grade: "Lớp 8",
      shareCode: "ab12cd34",
      isOnlineOpen: true,
      durationMinutes: 45,
    },
    initialSettings: {
      durationMinutes: 45,
      deadlineAt: null,
      showReviewAfterSubmit: true,
      instructions: "",
    },
    questionCounts: { total: 4, gradable: 3, essay: 1 },
    initialSubmissions: [],
    initialAnalytics: hwLib.buildHomeworkAnalytics(questions, []),
  };

  const freeHtml = renderToStaticMarkup(
    React.createElement(OnlineHomeworkDashboard, {
      ...baseDashboardProps,
      isPro: false,
    })
  );
  assert.ok(freeHtml.includes("Xuất Excel · Gói Pro"));
  assert.ok(freeHtml.includes("Top 5 câu cả lớp sai nhiều nhất"));

  const proHtml = renderToStaticMarkup(
    React.createElement(OnlineHomeworkDashboard, {
      ...baseDashboardProps,
      isPro: true,
    })
  );
  assert.ok(proHtml.includes("Xuất bảng điểm Excel (.xlsx)"));
});

test("buildHomeworkClassTeamOptions tạo danh sách chọn Lớp / Tổ đúng cho lớp gắn đề và đề dùng chung", () => {
  const classes = [
    {
      id: "c-8a1",
      name: "8A1",
      grade: "Lớp 8",
      teams: ["Tổ 2", "Tổ 1", "Tổ 4", "Tổ 3", "Tổ 1", ""],
    },
    {
      id: "c-8a2",
      name: "8A2",
      grade: "Lớp 8",
      teams: [],
    },
    {
      id: "c-9a1",
      name: "9A1",
      grade: "Lớp 9",
      teams: ["Tổ 1"],
    },
  ];

  // Đề gắn với lớp 8A1 (có chia Tổ 1..4) -> chỉ hiện lớp 8A1 & các tổ của 8A1, sắp xếp tự nhiên
  const linkedRes = hwLib.buildHomeworkClassTeamOptions({
    linkedClass: { id: "c-8a1", name: "8A1" },
    examGrade: "Lớp 8",
    classes,
  });
  assert.equal(linkedRes.linkedClassName, "8A1");
  assert.equal(linkedRes.defaultValue, "8A1");
  assert.deepEqual(
    linkedRes.options.map((o) => o.value),
    ["8A1", "8A1 - Tổ 1", "8A1 - Tổ 2", "8A1 - Tổ 3", "8A1 - Tổ 4"]
  );

  // Đề gắn với lớp 8A2 (chưa chia tổ) -> chỉ hiện lớp 8A2
  const noTeamRes = hwLib.buildHomeworkClassTeamOptions({
    linkedClass: { id: "c-8a2", name: "8A2" },
    examGrade: "Lớp 8",
    classes,
  });
  assert.deepEqual(
    noTeamRes.options.map((o) => o.value),
    ["8A2"]
  );

  // Đề dùng chung khối Lớp 8 -> lọc đúng 2 lớp khối 8 (8A1 và 8A2), không lẫn 9A1
  const sharedRes = hwLib.buildHomeworkClassTeamOptions({
    linkedClass: null,
    examGrade: "Lớp 8",
    classes,
  });
  assert.equal(sharedRes.linkedClassName, null);
  assert.equal(sharedRes.defaultValue, "");
  assert.equal(
    sharedRes.options.some((o) => o.value.startsWith("9A1")),
    false
  );
  assert.ok(sharedRes.options.some((o) => o.value === "8A1 - Tổ 1"));
  assert.ok(sharedRes.options.some((o) => o.value === "8A2"));

  // SSR render StudentOnlineTest có <select> thay cho <input> khi có classTeamOptions
  const selectHtml = renderToStaticMarkup(
    React.createElement(StudentOnlineTest, {
      state: "open",
      exam: {
        id: "ex-hw",
        title: "Đề 8A1",
        subject: "Toán",
        grade: "Lớp 8",
        shareCode: "ab12cd34",
        durationMinutes: 45,
        deadlineAt: null,
        instructions: "",
        showReviewAfterSubmit: true,
        linkedClassName: linkedRes.linkedClassName,
        classTeamOptions: linkedRes.options,
        defaultClassTeam: linkedRes.defaultValue,
      },
      questions: [],
    })
  );
  assert.ok(selectHtml.includes("<select"));
  assert.ok(selectHtml.includes("8A1 — Tổ 1"));
  assert.ok(selectHtml.includes("8A1 — Tổ 4"));
});

