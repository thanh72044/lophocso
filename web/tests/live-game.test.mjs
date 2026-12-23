import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTypeScript } from "./load-typescript.mjs";

const gameLib = loadTypeScript("src/lib/game/liveGame.ts");
const { normalizeQuestionRow } = loadTypeScript("src/lib/exams/questions.ts");
const { LiveGameHost } = loadTypeScript(
  "src/components/play/LiveGameHost.tsx"
);
const { StudentJoinGame } = loadTypeScript(
  "src/components/play/StudentJoinGame.tsx"
);

function makeSampleQuestions() {
  return [
    normalizeQuestionRow({
      id: "q-mc",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: "Đại số",
      question_type: "multiple_choice",
      cognitive_level: "nhan_biet",
      points: 1,
      content: "Tính $2 + 3$:",
      answer_data: { options: ["4", "5", "6", "7"], correctIndex: 1 },
      explanation: "2 + 3 = 5",
      sort_order: 1,
    }),
    normalizeQuestionRow({
      id: "q-tf",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: "Hình học",
      question_type: "true_false_4",
      cognitive_level: "thong_hieu",
      points: 1,
      content: "Xét hình vuông:",
      answer_data: {
        statements: [
          { text: "Ý a", isTrue: true },
          { text: "Ý b", isTrue: false },
          { text: "Ý c", isTrue: true },
          { text: "Ý d", isTrue: false },
        ],
      },
      sort_order: 2,
    }),
    normalizeQuestionRow({
      id: "q-sa",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: "Số học",
      question_type: "short_answer",
      cognitive_level: "van_dung",
      points: 1,
      content: "Một nửa của 5 là:",
      answer_data: { answer: "2,5", acceptVariants: ["5/2"] },
      sort_order: 3,
    }),
    normalizeQuestionRow({
      id: "q-es",
      exam_id: "ex-1",
      user_id: "u-1",
      topic: "Tự luận",
      question_type: "essay",
      cognitive_level: "van_dung",
      points: 2,
      content: "Chứng minh định lí...",
      answer_data: { rubric: "Biểu điểm bí mật" },
      sort_order: 4,
    }),
  ];
}

test("sanitizeQuestionForStudent xóa sạch đáp án đúng và bỏ qua câu tự luận", () => {
  const [mc, tf, sa, es] = makeSampleQuestions();

  const safeMc = gameLib.sanitizeQuestionForStudent(mc, 0, 3);
  assert.ok(safeMc);
  assert.deepEqual(safeMc.options, ["4", "5", "6", "7"]);
  assert.equal("correctIndex" in safeMc, false);
  assert.equal("explanation" in safeMc, false);

  const safeTf = gameLib.sanitizeQuestionForStudent(tf, 1, 3);
  assert.ok(safeTf);
  assert.deepEqual(safeTf.statements, ["Ý a", "Ý b", "Ý c", "Ý d"]);
  assert.equal(JSON.stringify(safeTf).includes("isTrue"), false);

  const safeSa = gameLib.sanitizeQuestionForStudent(sa, 2, 3);
  assert.ok(safeSa);
  assert.equal(JSON.stringify(safeSa).includes("2,5"), false);
  assert.equal(JSON.stringify(safeSa).includes("5/2"), false);

  assert.equal(gameLib.sanitizeQuestionForStudent(es, 3, 3), null);
});

test("gradeLiveAnswer chấm điểm chính xác trên server cho cả 3 dạng và tính thưởng tốc độ", () => {
  const [mc, tf, sa] = makeSampleQuestions();

  const fastCorrect = gameLib.gradeLiveAnswer({
    question: mc,
    submitted: { type: "multiple_choice", selectedIndex: 1 },
    elapsedMs: 2000,
    timeLimitSec: 30,
  });
  const slowCorrect = gameLib.gradeLiveAnswer({
    question: mc,
    submitted: { type: "multiple_choice", selectedIndex: 1 },
    elapsedMs: 25000,
    timeLimitSec: 30,
  });
  const wrongMc = gameLib.gradeLiveAnswer({
    question: mc,
    submitted: { type: "multiple_choice", selectedIndex: 0 },
    elapsedMs: 2000,
    timeLimitSec: 30,
  });
  assert.equal(fastCorrect.isCorrect, true);
  assert.ok(fastCorrect.livePoints > slowCorrect.livePoints);
  assert.equal(wrongMc.isCorrect, false);
  assert.equal(wrongMc.livePoints, 0);

  // Đúng/Sai 4 ý: đúng 3/4 ý theo CV 7991 -> accuracy = 0.5
  const tf3of4 = gameLib.gradeLiveAnswer({
    question: tf,
    submitted: { type: "true_false_4", choices: [true, false, true, true] },
    trueFalseScoring: "progressive",
    elapsedMs: 5000,
    timeLimitSec: 30,
  });
  assert.equal(tf3of4.isCorrect, false);
  assert.equal(tf3of4.accuracy, 0.5);
  assert.equal(tf3of4.earnedExamPoints, 0.5);
  assert.ok(tf3of4.livePoints > 0);

  // Trả lời ngắn chuẩn hóa 2.5 khớp với 2,5 và 5/2 khớp acceptVariants
  assert.equal(
    gameLib.gradeLiveAnswer({
      question: sa,
      submitted: { type: "short_answer", text: " 2.5 " },
    }).isCorrect,
    true
  );
  assert.equal(
    gameLib.gradeLiveAnswer({
      question: sa,
      submitted: { type: "short_answer", text: "5/2" },
    }).isCorrect,
    true
  );
});

test("rankLiveLeaderboard và computeQuestionResponseStats xếp hạng đồng hạng và đếm lựa chọn chính xác", () => {
  const rows = [
    {
      id: "sub-1",
      student_name: "An",
      class_name: "8A1",
      score: 10,
      answers_json: {
        _token: "t1",
        livePoints: 950,
        correctCount: 1,
        streak: 1,
        answers: {
          "q-mc": {
            questionId: "q-mc",
            questionType: "multiple_choice",
            submitted: { type: "multiple_choice", selectedIndex: 1 },
            isCorrect: true,
            accuracy: 1,
            earnedExamPoints: 1,
            livePoints: 950,
            answeredAt: "2026-12-20T00:00:00Z",
          },
        },
      },
    },
    {
      id: "sub-2",
      student_name: "Bình",
      class_name: "8A1",
      score: 10,
      answers_json: {
        _token: "t2",
        livePoints: 950,
        correctCount: 1,
        streak: 1,
        answers: {
          "q-mc": {
            questionId: "q-mc",
            questionType: "multiple_choice",
            submitted: { type: "multiple_choice", selectedIndex: 1 },
            isCorrect: true,
            accuracy: 1,
            earnedExamPoints: 1,
            livePoints: 950,
            answeredAt: "2026-12-20T00:00:01Z",
          },
        },
      },
    },
    {
      id: "sub-3",
      student_name: "Chi",
      class_name: "8A1",
      score: 0,
      answers_json: {
        _token: "t3",
        livePoints: 0,
        correctCount: 0,
        streak: 0,
        answers: {
          "q-mc": {
            questionId: "q-mc",
            questionType: "multiple_choice",
            submitted: { type: "multiple_choice", selectedIndex: 0 },
            isCorrect: false,
            accuracy: 0,
            earnedExamPoints: 0,
            livePoints: 0,
            answeredAt: "2026-12-20T00:00:02Z",
          },
        },
      },
    },
  ];

  const board = gameLib.rankLiveLeaderboard(rows);
  assert.equal(board[0].rank, 1);
  assert.equal(board[1].rank, 1);
  assert.equal(board[2].rank, 3);

  const stats = gameLib.computeQuestionResponseStats(rows, "q-mc");
  assert.equal(stats.answeredCount, 3);
  assert.equal(stats.correctCount, 2);
  assert.deepEqual(stats.mcCounts, [1, 2, 0, 0]);

  assert.equal(gameLib.formatPinDisplay("482915"), "482 915");
});

test("LiveGameHost và StudentJoinGame render SSR đầy đủ giới hạn phòng và form nhập PIN 6 số", () => {
  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
  const before = names.map((name) => process.env[name]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://live-test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "live-test-anon-key";
  try {
    const allSample = makeSampleQuestions();
    const gradable = gameLib.filterAutoGradableQuestions(allSample);
    const essays = allSample.filter((q) => q.question_type === "essay");
    const hostHtml = renderToStaticMarkup(
      React.createElement(LiveGameHost, {
        exam: {
          id: "ex-1",
          title: "Kiểm tra Toán 8A1",
          subject: "Toán",
          grade: "Lớp 8",
          standard: "cv7991",
        },
        gradableQuestions: gradable,
        skippedEssayCount: essays.length,
        skippedEssayQuestions: essays,
        maxPlayers: 15,
        isPro: false,
      })
    );
    assert.ok(hostHtml.includes("Mở Phòng Game Live Quét QR"));
    assert.ok(hostHtml.includes("Tối đa 15 HS"));
    assert.ok(hostHtml.includes("3 / 4 câu"));
    assert.ok(hostHtml.includes("bỏ qua 1 câu tự luận"));
    assert.ok(hostHtml.includes("Đề có 1 câu Tự luận sẽ không đưa vào Game Live QR"));
    assert.ok(hostHtml.includes("Chứng minh định lí..."));
    assert.ok(hostHtml.includes("/play/ex-1/host"));
    assert.ok(hostHtml.includes("Tiếp tục Game Live QR (3 câu)"));

    // Khi khôi phục phòng đang chơi (F5 / tab tự reload), hiện ngay danh sách HS từ Server & KHÔNG hiện lại hộp thoại hỏi câu Tự luận
    const restoredHostHtml = renderToStaticMarkup(
      React.createElement(LiveGameHost, {
        exam: {
          id: "ex-1",
          title: "Kiểm tra Toán 8A1",
          subject: "Toán",
          grade: "Lớp 8",
          standard: "cv7991",
        },
        gradableQuestions: gradable,
        skippedEssayCount: essays.length,
        skippedEssayQuestions: essays,
        initialSession: {
          id: "sess-active-1",
          pin_code: "275980",
          status: "playing",
          current_question_index: 0,
        },
        initialSnapshot: {
          playerCount: 2,
          completedAllCount: 1,
          pendingPlayers: [],
          leaderboard: [
            {
              submissionId: "s-1",
              studentName: "Nguyễn Văn A",
              className: "8A1",
              livePoints: 0,
              score: 0,
              correctCount: 0,
              answeredCount: 3,
              streak: 0,
              rank: 1,
            },
            {
              submissionId: "s-2",
              studentName: "Lê Văn B",
              className: "8A1",
              livePoints: 0,
              score: 0,
              correctCount: 0,
              answeredCount: 1,
              streak: 0,
              rank: 1,
            },
          ],
          questionStats: [],
        },
        maxPlayers: 15,
        isPro: false,
      })
    );
    assert.ok(restoredHostHtml.includes("275 980"));
    assert.ok(restoredHostHtml.includes("Phòng đã khóa"));
    assert.ok(restoredHostHtml.includes("Nguyễn Văn A"));
    assert.ok(restoredHostHtml.includes("Lê Văn B"));
    assert.ok(restoredHostHtml.includes("2 / 15 HS"));
    assert.ok(
      !restoredHostHtml.includes("Đề có 1 câu Tự luận sẽ không đưa vào")
    );

    const studentHtml = renderToStaticMarkup(
      React.createElement(StudentJoinGame, { initialPin: "482915" })
    );
    assert.ok(studentHtml.includes("Tham gia Game LớpHọcSố"));
    assert.ok(studentHtml.includes("482915"));
    assert.ok(studentHtml.includes("Vào phòng chơi ngay"));
  } finally {
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name];
      else process.env[name] = before[index];
    });
  }
});

test("splitSubmissionsByAdmission, sanitizeAllQuestionsForStudent và buildStudentResultReview hoạt động chuẩn cho phòng tự khóa & tự tốc độ", () => {
  const mixed = [
    {
      id: "s-ok",
      student_name: "An",
      class_name: "8A1",
      answers_json: { _token: "a", admissionStatus: "approved" },
    },
    {
      id: "s-wait",
      student_name: "Minh",
      class_name: "8A1",
      answers_json: { _token: "b", admissionStatus: "pending" },
    },
  ];
  const { approved, pending } = gameLib.splitSubmissionsByAdmission(mixed);
  assert.equal(approved.length, 1);
  assert.equal(approved[0].id, "s-ok");
  assert.equal(pending.length, 1);
  assert.equal(pending[0].studentName, "Minh");

  const allSample = makeSampleQuestions();
  const safeAll = gameLib.sanitizeAllQuestionsForStudent(allSample);
  assert.equal(safeAll.length, 3);
  assert.equal(JSON.stringify(safeAll).includes("correctIndex"), false);
  assert.equal(JSON.stringify(safeAll).includes("isTrue"), false);
  assert.equal(JSON.stringify(safeAll).includes("2,5"), false);

  const gradable = gameLib.filterAutoGradableQuestions(allSample);
  const review = gameLib.buildStudentResultReview(gradable, {
    "q-mc": {
      questionId: "q-mc",
      questionType: "multiple_choice",
      submitted: { type: "multiple_choice", selectedIndex: 1 },
      isCorrect: true,
      accuracy: 1,
      earnedExamPoints: 1,
      livePoints: 920,
      answeredAt: "2026-12-21T00:00:00Z",
    },
  });
  assert.equal(review.length, 3);
  assert.equal(review[0].isCorrect, true);
  assert.equal(review[0].correctAnswerText, "B. 5");
  assert.equal(review[1].answered, false);
});

