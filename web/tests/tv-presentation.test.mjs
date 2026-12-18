import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTypeScript } from "./load-typescript.mjs";

const tvLib = loadTypeScript("src/lib/play/tvSession.ts");
const { normalizeQuestionRow } = loadTypeScript("src/lib/exams/questions.ts");
const { TvPresentationHost } = loadTypeScript(
  "src/components/play/TvPresentationHost.tsx"
);
const { LuckyWheelModal } = loadTypeScript(
  "src/components/play/LuckyWheelPanel.tsx"
);

test("extractTeamsFromStudents gom đúng Tổ của lớp và tự tạo đội dự phòng khi lớp không chia Tổ", () => {
  const students = [
    { id: "s1", class_id: "c1", order_no: 1, full_name: "Nguyễn Văn An", team_name: "Tổ 2", total_stars: 1 },
    { id: "s2", class_id: "c1", order_no: 2, full_name: "Trần Thị Bình", team_name: "Tổ 1", total_stars: 0 },
    { id: "s3", class_id: "c1", order_no: 3, full_name: "Lê Minh Châu", team_name: "Tổ 1", total_stars: 2 },
  ];
  assert.deepEqual(tvLib.extractTeamsFromStudents(students), [
    { name: "Tổ 1", memberCount: 2 },
    { name: "Tổ 2", memberCount: 1 },
  ]);

  const noTeamStudents = [
    { id: "s4", class_id: "c2", order_no: 1, full_name: "Phạm Đức", team_name: null, total_stars: 0 },
  ];
  const fallbackTeams = tvLib.extractTeamsFromStudents(noTeamStudents, 4);
  assert.equal(fallbackTeams.length, 4);
  assert.equal(fallbackTeams[0].name, "Đội 1");
});

test("computeWheelSpin tính đúng góc xoay sao cho tâm lát cắt người trúng dừng ngay kim 12 giờ", () => {
  const students = tvLib.buildFallbackNumberedStudents(8);
  const res = tvLib.computeWheelSpin(students, 120, 0.4, 5);
  assert.ok(res);
  assert.equal(res.winnerIndex, 3);
  assert.equal(res.winner.full_name, "Số 4");
  assert.ok(res.targetRotationDeg > 120 + 5 * 360 - 1);

  const sliceAngle = 360 / students.length;
  const finalCenterAngle =
    ((res.targetRotationDeg + (res.winnerIndex + 0.5) * sliceAngle) % 360 +
      360) %
    360;
  // Tâm lát cắt nằm sát 0 độ (vị trí kim chỉ 12 giờ)
  assert.ok(finalCenterAngle < 0.01 || Math.abs(finalCenterAngle - 360) < 0.01);
});

test("applyTeamScoreDelta và rankTeamStandings xử lý không âm và đồng hạng chính xác", () => {
  let scores = {};
  scores = tvLib.applyTeamScoreDelta(scores, "Tổ 1", 3);
  scores = tvLib.applyTeamScoreDelta(scores, "Tổ 2", 3);
  scores = tvLib.applyTeamScoreDelta(scores, "Tổ 3", -5);
  assert.equal(scores["Tổ 3"], 0);

  const standings = tvLib.rankTeamStandings(
    [
      { name: "Tổ 1", memberCount: 10 },
      { name: "Tổ 2", memberCount: 10 },
      { name: "Tổ 3", memberCount: 10 },
    ],
    scores
  );
  assert.equal(standings[0].rank, 1);
  assert.equal(standings[1].rank, 1);
  assert.equal(standings[2].rank, 3);
});

test("TvPresentationHost và LuckyWheelModal hiển thị sân khấu Tivi, KaTeX, bảng điểm Tổ và vòng quay SVG", () => {
  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
  const before = names.map((name) => process.env[name]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://tv-test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "tv-test-anon-key";
  try {
    const students = [
      { id: "s1", class_id: "c1", order_no: 1, full_name: "Nguyễn Văn An", team_name: "Tổ 1", total_stars: 3 },
      { id: "s2", class_id: "c1", order_no: 2, full_name: "Trần Thị Bình", team_name: "Tổ 2", total_stars: 1 },
    ];
    const hostHtml = renderToStaticMarkup(
      React.createElement(TvPresentationHost, {
        userId: "u-1",
        exam: {
          id: "ex-tv-1",
          title: "Ôn tập giữa kỳ Toán 8",
          subject: "Toán",
          grade: "Lớp 8",
          standard: "cv7991",
          linkedClassId: "c1",
          linkedClassName: "8A1",
        },
        questions: [
          normalizeQuestionRow({
            id: "q-1",
            exam_id: "ex-tv-1",
            user_id: "u-1",
            topic: "Đa thức",
            question_type: "multiple_choice",
            cognitive_level: "nhan_biet",
            points: 0.25,
            content: "Giá trị của $3^2 + 1$ là:",
            answer_data: {
              options: ["8", "9", "10", "11"],
              correctIndex: 2,
              imageUrl:
                "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
              imageCaption: "Hình 1: Minh họa trên Tivi",
            },
            sort_order: 1,
          }),
        ],
        classes: [{ id: "c1", name: "8A1", grade: "Lớp 8" }],
        studentsByClass: { c1: students },
      })
    );

    assert.ok(hostHtml.includes("Ôn tập giữa kỳ Toán 8"));
    assert.ok(hostHtml.includes("Vòng quay gọi tên"));
    assert.ok(hostHtml.includes("Lớp 8A1 (2 HS)"));
    assert.ok(hostHtml.includes("Thi đua theo Tổ / Đội"));
    assert.ok(hostHtml.includes("Tổ 1"));
    assert.ok(hostHtml.includes("Tổ 2"));
    assert.ok(hostHtml.includes("katex"));
    assert.ok(hostHtml.includes("Hình 1: Minh họa trên Tivi"));
    assert.ok(hostHtml.includes("Phóng to"));
    assert.ok(hostHtml.includes("kahoot-option-pop"));
    assert.ok(hostHtml.includes("#e21b3c"));
    assert.ok(hostHtml.includes("#1368ce"));
    assert.ok(hostHtml.includes("#d89e00"));
    assert.ok(hostHtml.includes("#26890c"));

    const wheelHtml = renderToStaticMarkup(
      React.createElement(LuckyWheelModal, {
        students,
        calledIds: new Set(),
        excludeCalled: true,
        soundEnabled: false,
        canPersistStars: true,
        onToggleExcludeCalled() {},
        onResetCalled() {},
        onSelectWinner() {},
        async onAwardStudent() {},
        onClose() {},
      })
    );
    assert.ok(wheelHtml.includes("Vòng quay may mắn gọi tên học sinh"));
    assert.ok(wheelHtml.includes("QUAY NGAY"));
    assert.ok(wheelHtml.includes("Nguyễn Văn An"));
  } finally {
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name];
      else process.env[name] = before[index];
    });
  }
});

