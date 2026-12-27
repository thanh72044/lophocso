import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTypeScript } from "./load-typescript.mjs";

const behaviorLib = loadTypeScript("src/lib/classes/behavior.ts");
const { BehaviorBoard } = loadTypeScript(
  "src/components/classes/BehaviorBoard.tsx"
);

function makeSampleStudents() {
  return [
    {
      id: "st-1",
      class_id: "cls-8a1",
      order_no: 1,
      full_name: "Nguyễn Minh An",
      team_name: "Tổ 1",
      total_stars: 8,
    },
    {
      id: "st-2",
      class_id: "cls-8a1",
      order_no: 2,
      full_name: "Trần Gia Bảo",
      team_name: "Tổ 1",
      total_stars: 4,
    },
    {
      id: "st-3",
      class_id: "cls-8a1",
      order_no: 3,
      full_name: "Lê Khánh Chi",
      team_name: "Tổ 2",
      total_stars: 10,
    },
    {
      id: "st-4",
      class_id: "cls-8a1",
      order_no: 4,
      full_name: "Phạm Quốc Dũng",
      team_name: "Tổ 2",
      total_stars: -1,
    },
  ];
}

test("normalizeBehaviorPoints & normalizeBehaviorReason kiểm tra hợp lệ chặt chẽ", () => {
  assert.equal(behaviorLib.normalizeBehaviorPoints(1), 1);
  assert.equal(behaviorLib.normalizeBehaviorPoints(-2), -2);
  assert.equal(behaviorLib.normalizeBehaviorPoints("3"), 3);
  assert.equal(behaviorLib.normalizeBehaviorPoints(0), null);
  assert.equal(behaviorLib.normalizeBehaviorPoints(11), null);
  assert.equal(behaviorLib.normalizeBehaviorPoints(-15), null);
  assert.equal(behaviorLib.normalizeBehaviorPoints("abc"), null);

  assert.equal(
    behaviorLib.normalizeBehaviorReason("  Phát biểu   xây dựng bài  "),
    "Phát biểu xây dựng bài"
  );
  assert.equal(behaviorLib.normalizeBehaviorReason("   "), null);
  assert.equal(behaviorLib.normalizeBehaviorReason(null), null);
  assert.equal(
    behaviorLib.normalizeBehaviorReason("a".repeat(200)).length,
    120
  );
});

test("computeBehaviorSummary tính chuẩn tổng sao, biến động hôm nay theo giờ VN, Top 3 và bảng xếp hạng Tổ", () => {
  const students = makeSampleStudents();
  // Mốc 15:00 ngày 26/12/2026 giờ Việt Nam (08:00 UTC)
  const nowMs = Date.parse("2026-12-26T08:00:00.000Z");

  const logs = [
    {
      id: "log-1",
      student_id: "st-3",
      points: 2,
      reason: "Trực nhật tốt",
      created_at: "2026-12-26T02:00:00.000Z", // 09:00 giờ VN (hôm nay)
    },
    {
      id: "log-2",
      student_id: "st-4",
      points: -1,
      reason: "Quên làm bài tập",
      created_at: "2026-12-26T03:30:00.000Z", // 10:30 giờ VN (hôm nay)
    },
    {
      id: "log-old",
      student_id: "st-1",
      points: 3,
      reason: "Điểm 10 kiểm tra",
      created_at: "2026-12-24T10:00:00.000Z", // 2 ngày trước
    },
  ];

  const summary = behaviorLib.computeBehaviorSummary(students, logs, nowMs);
  assert.equal(summary.totalStudents, 4);
  assert.equal(summary.totalClassStars, 21); // 8 + 4 + 10 - 1
  assert.equal(summary.todayLogsCount, 2);
  assert.equal(summary.todayPositivePoints, 2);
  assert.equal(summary.todayNegativePoints, 1);
  assert.equal(summary.todayDeltaByStudent["st-3"], 2);
  assert.equal(summary.todayDeltaByStudent["st-4"], -1);
  assert.equal(summary.todayDeltaByStudent["st-1"], undefined);

  // Top 3 học sinh: Lê Khánh Chi (10), Nguyễn Minh An (8), Trần Gia Bảo (4)
  assert.deepEqual(
    summary.topStudents.map((s) => s.full_name),
    ["Lê Khánh Chi", "Nguyễn Minh An", "Trần Gia Bảo"]
  );

  // Xếp hạng Tổ: Tổ 1 (8+4 = 12 sao) đứng trên Tổ 2 (10-1 = 9 sao)
  assert.equal(summary.teamStandings.length, 2);
  assert.equal(summary.teamStandings[0].teamName, "Tổ 1");
  assert.equal(summary.teamStandings[0].totalStars, 12);
  assert.equal(summary.teamStandings[1].teamName, "Tổ 2");
  assert.equal(summary.teamStandings[1].totalStars, 9);
});

test("SSR render BehaviorBoard đầy đủ nút chấm 1 chạm, bảng Tổ và nhật ký thi đua", () => {
  const students = makeSampleStudents();
  const nowMs = Date.parse("2026-12-26T08:00:00.000Z");
  const logs = [
    {
      id: "log-1",
      student_id: "st-3",
      points: 1,
      reason: "Phát biểu xây dựng bài",
      created_at: "2026-12-26T02:00:00.000Z",
    },
    {
      id: "log-2",
      student_id: "st-4",
      points: -1,
      reason: "Quên làm bài tập",
      created_at: "2026-12-26T02:05:00.000Z",
    },
  ];

  const html = renderToStaticMarkup(
    React.createElement(BehaviorBoard, {
      classInfo: {
        id: "cls-8a1",
        name: "8A1",
        grade: "Lớp 8",
        school_year: "2025-2026",
      },
      allClasses: [
        {
          id: "cls-8a1",
          name: "8A1",
          grade: "Lớp 8",
          school_year: "2025-2026",
        },
      ],
      initialStudents: students,
      initialLogs: logs,
      initialNowMs: nowMs,
    })
  );

  assert.ok(html.includes("Lớp 8A1 (4 học sinh)"));
  assert.ok(html.includes("Bảng sao theo Tổ"));
  assert.ok(html.includes("+1 cả Tổ"));
  assert.ok(html.includes("Nguyễn Minh An"));
  assert.ok(html.includes("Lê Khánh Chi"));
  assert.ok(html.includes("Phát biểu"));
  assert.ok(html.includes("Trực nhật"));
  assert.ok(html.includes("Quên bài"));
  assert.ok(html.includes("Nhật ký thi đua (2)"));
  assert.ok(html.includes("Học sinh được cộng điểm (1)"));
  assert.ok(html.includes("Học sinh bị trừ điểm (1)"));
});

