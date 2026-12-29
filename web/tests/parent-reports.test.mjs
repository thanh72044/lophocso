import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTypeScript } from "./load-typescript.mjs";

const reportLib = loadTypeScript("src/lib/reports/parentReport.ts");
const { ReportsWorkspace } = loadTypeScript(
  "src/components/reports/ReportsWorkspace.tsx"
);
const { ParentClassLookup } = loadTypeScript(
  "src/components/reports/ParentClassLookup.tsx"
);

function makeSampleData() {
  const students = [
    {
      id: "st-1",
      class_id: "cls-8a1",
      order_no: 1,
      full_name: "Nguyễn Văn An",
      team_name: "Tổ 1",
      parent_share_code: "a1b2c3d4e5f6",
      total_stars: 7,
    },
    {
      id: "st-2",
      class_id: "cls-8a1",
      order_no: 2,
      full_name: "Trần Thị Bình",
      team_name: "Tổ 2",
      parent_share_code: "f6e5d4c3b2a1",
      total_stars: -2,
    },
  ];

  const behaviorLogs = [
    {
      id: "log-pos",
      student_id: "st-1",
      points: 2,
      reason: "Trực nhật / Giữ vệ sinh tốt",
      created_at: "2026-12-27T08:00:00.000Z",
    },
    {
      id: "log-comment-old",
      student_id: "st-1",
      points: 0,
      reason: reportLib.encodeParentCommentReason("Nhận xét cũ."),
      created_at: "2026-12-26T08:00:00.000Z",
    },
    {
      id: "log-comment-new",
      student_id: "st-1",
      points: 0,
      reason: reportLib.encodeParentCommentReason("Em An chăm ngoan, tiến bộ rõ."),
      created_at: "2026-12-27T09:00:00.000Z",
    },
    {
      id: "log-neg",
      student_id: "st-2",
      points: -1,
      reason: "Quên làm bài tập",
      created_at: "2026-12-27T08:15:00.000Z",
    },
  ];

  const submissions = [
    {
      id: "sub-1",
      exam_id: "ex-1",
      exam_title: "Kiểm tra Giữa kì I Toán 8",
      exam_subject: "Toán",
      mode: "online_homework",
      student_name: "  nguyễn văn an ",
      class_name: "8A1 - Tổ 1",
      score: 9,
      submitted_at: "2026-12-26T10:00:00.000Z",
    },
    {
      id: "sub-2",
      exam_id: "ex-2",
      exam_title: "Kiểm tra 15 phút",
      exam_subject: "Toán",
      mode: "online_homework",
      student_name: "Nguyễn Văn An",
      class_name: "8A1",
      score: 8,
      submitted_at: "2026-12-27T10:00:00.000Z",
    },
    {
      id: "sub-other-class",
      exam_id: "ex-1",
      exam_title: "Kiểm tra Giữa kì I Toán 8",
      exam_subject: "Toán",
      mode: "online_homework",
      student_name: "Nguyễn Văn An",
      class_name: "9A2",
      score: 2,
      submitted_at: "2026-12-27T10:00:00.000Z",
    },
  ];

  return { students, behaviorLogs, submissions };
}

test("encode/decode/isParentCommentLog tách biệt hoàn toàn nhận xét phụ huynh khỏi nhật ký sao", () => {
  const encoded = reportLib.encodeParentCommentReason("  Em học rất tốt! ");
  assert.equal(encoded.startsWith(reportLib.PARENT_COMMENT_PREFIX), true);
  assert.equal(
    reportLib.isParentCommentLog({ points: 0, reason: encoded }),
    true
  );
  assert.equal(
    reportLib.isParentCommentLog({ points: 1, reason: "Phát biểu" }),
    false
  );
  assert.equal(reportLib.decodeParentCommentReason(encoded), "Em học rất tốt!");
});

test("buildClassStudentReports gom đúng sao thi đua, lời nhận xét mới nhất và đối chiếu điểm theo tên + lớp", () => {
  const { students, behaviorLogs, submissions } = makeSampleData();
  const reports = reportLib.buildClassStudentReports({
    className: "8A1",
    students,
    behaviorLogs,
    submissions,
  });

  assert.equal(reports.length, 2);

  // Nguyễn Văn An: 2 bài lớp 8A1 (9đ và 8đ -> TB 8.5), KHÔNG lẫn bài lớp 9A2; nhận xét mới nhất được giữ, không lẫn vào recentLogs sao
  const an = reports[0];
  assert.equal(an.exams.count, 2);
  assert.equal(an.exams.averageScore, 8.5);
  assert.equal(an.behavior.positiveCount, 1);
  assert.equal(an.behavior.recentLogs.length, 1);
  assert.equal(an.savedComment, "Em An chăm ngoan, tiến bộ rõ.");

  // Trần Thị Bình: chưa có bài thi, có 1 lượt trừ sao
  const binh = reports[1];
  assert.equal(binh.exams.count, 0);
  assert.equal(binh.exams.averageScore, null);
  assert.equal(binh.behavior.negativeCount, 1);
  assert.equal(binh.savedComment, "");
});

test("buildRuleBasedStudentComment & buildZaloParentMessage tạo nội dung chuẩn tiếng Việt (0đ AI)", () => {
  const { students, behaviorLogs, submissions } = makeSampleData();
  const [an, binh] = reportLib.buildClassStudentReports({
    className: "8A1",
    students,
    behaviorLogs,
    submissions,
  });

  const anComment = reportLib.buildRuleBasedStudentComment({
    bundle: an,
    className: "8A1",
    tone: "khich_le",
  });
  assert.ok(anComment.includes("Nguyễn Văn An"));
  assert.ok(anComment.includes("8,50/10"));
  assert.ok(anComment.includes("7 sao"));

  const binhComment = reportLib.buildRuleBasedStudentComment({
    bundle: binh,
    className: "8A1",
    tone: "trang_trong",
  });
  assert.ok(binhComment.includes("Trần Thị Bình"));
  assert.ok(binhComment.includes("quên làm bài tập"));

  const zaloPro = reportLib.buildZaloParentMessage({
    bundle: an,
    className: "8A1",
    teacherName: "Trần Thanh",
    schoolName: "THCS Nguyễn Du",
    comment: an.savedComment,
    shareUrl: "https://lophocso-beta.vercel.app/parent/a1b2c3d4e5f6",
  });
  assert.ok(zaloPro.includes("PHIẾU NHẬN XÉT HỌC TẬP — LỚP 8A1"));
  assert.ok(zaloPro.includes("https://lophocso-beta.vercel.app/parent/a1b2c3d4e5f6"));
  assert.ok(zaloPro.includes("Trần Thanh"));

  const zaloFree = reportLib.buildZaloParentMessage({
    bundle: an,
    className: "8A1",
    teacherName: "Trần Thanh",
    schoolName: "",
    comment: an.savedComment,
    shareUrl: null,
  });
  assert.equal(zaloFree.includes("http"), false);
});

test("SSR render ReportsWorkspace kiểm tra khóa link phụ huynh ở gói Free và mở ở gói Pro", () => {
  const { students, behaviorLogs, submissions } = makeSampleData();
  const reports = reportLib.buildClassStudentReports({
    className: "8A1",
    students,
    behaviorLogs,
    submissions,
  });

  const baseProps = {
    allClasses: [
      { id: "cls-8a1", name: "8A1", grade: "Lớp 8", school_year: "2025-2026" },
    ],
    selectedClass: {
      id: "cls-8a1",
      name: "8A1",
      grade: "Lớp 8",
      school_year: "2025-2026",
    },
    initialReports: reports,
    teacherName: "Cô Lan",
    schoolName: "THCS Lê Lợi",
    isAdmin: false,
    initialAiCredits: 5,
  };

  const freeHtml = renderToStaticMarkup(
    React.createElement(ReportsWorkspace, { ...baseProps, isPro: false })
  );
  assert.ok(freeHtml.includes("PHIẾU NHẬN XÉT HỌC TẬP"));
  assert.ok(freeHtml.includes("Tính năng gói Pro"));
  assert.ok(freeHtml.includes("Sao chép gửi Zalo Phụ huynh"));

  const proHtml = renderToStaticMarkup(
    React.createElement(ReportsWorkspace, { ...baseProps, isPro: true })
  );
  assert.ok(proHtml.includes("PHIẾU NHẬN XÉT HỌC TẬP"));
  assert.ok(proHtml.includes("Thi Online &amp; Thi giấy"));
  assert.equal(proHtml.includes("Tính năng gói Pro"), false);
});

test("Chỉ lấy điểm Thi Online + điểm Thi giấy nhập tay, KHÔNG trộn điểm Game Live QR", () => {
  const { students, behaviorLogs, submissions } = makeSampleData();
  const paperLog = {
    id: "log-paper-1",
    student_id: "st-1",
    points: 0,
    reason: reportLib.encodePaperScoreReason({
      title: "Kiểm tra 15 phút (Giấy)",
      score: 10,
      examDate: "2026-12-27T12:00:00.000Z",
    }),
    created_at: "2026-12-27T12:00:00.000Z",
  };
  const liveQrSub = {
    id: "sub-live",
    exam_id: "ex-1",
    exam_title: "Game ôn bài trên lớp",
    exam_subject: "Toán",
    mode: "live_qr",
    student_name: "Nguyễn Văn An",
    class_name: "8A1",
    score: 1, // điểm game chơi vui -> KHÔNG được kéo tụt điểm TB!
    submitted_at: "2026-12-27T11:00:00.000Z",
  };

  assert.equal(reportLib.parsePaperScoreValue("8,5"), 8.5);
  assert.equal(reportLib.parsePaperScoreValue("10"), 10);
  assert.equal(reportLib.parsePaperScoreValue("11"), null);
  assert.equal(reportLib.parsePaperScoreValue("-1"), null);

  const reports = reportLib.buildClassStudentReports({
    className: "8A1",
    students,
    behaviorLogs: [...behaviorLogs, paperLog],
    submissions: [...submissions, liveQrSub],
  });

  // Nguyễn Văn An: 2 bài Thi Online (9đ, 8đ) + 1 bài Thi giấy (10đ) = 3 bài, TB 9.0 (KHÔNG tính bài live_qr 1đ)
  const an = reports[0];
  assert.equal(an.exams.count, 3);
  assert.equal(an.exams.averageScore, 9);
  assert.equal(
    an.exams.recentSubmissions.some((s) => s.mode === "live_qr"),
    false
  );
  assert.equal(
    an.exams.recentSubmissions.some((s) => s.mode === "paper_exam"),
    true
  );
  // Log điểm giấy không bị lọt vào danh sách nhật ký sao
  assert.equal(an.behavior.recentLogs.length, 1);
});

test("Xác thực 2 yếu tố tra cứu phụ huynh (Họ tên + 4 số cuối SĐT hoặc Mã PIN 6 ký tự) & dán nhanh Excel", () => {
  const { students, behaviorLogs, submissions } = makeSampleData();
  const phoneLog = {
    id: "log-phone-1",
    student_id: "st-1",
    points: 0,
    reason: reportLib.encodeParentPhoneReason("0912-345-678"),
    created_at: "2026-12-28T00:00:00.000Z",
  };

  const reports = reportLib.buildClassStudentReports({
    className: "8A1",
    students,
    behaviorLogs: [...behaviorLogs, phoneLog],
    submissions,
  });

  const an = reports[0];
  assert.equal(an.parentPhone, "0912345678");
  assert.equal(an.lookupPin, "A1B2C3");
  // Log SĐT không lọt vào nhật ký sao thi đua
  assert.equal(an.behavior.recentLogs.length, 1);

  // Khớp Họ tên (không cần dấu vẫn nhận) + 4 số cuối SĐT
  assert.equal(
    reportLib.verifyParentLookupMatch({
      inputName: "nguyen van an",
      inputSecret: "5678",
      studentName: an.student.full_name,
      parentPhone: an.parentPhone,
      lookupPin: an.lookupPin,
    }),
    true
  );

  // Khớp Họ tên + SĐT đầy đủ
  assert.equal(
    reportLib.verifyParentLookupMatch({
      inputName: "Nguyễn Văn An",
      inputSecret: "0912 345 678",
      studentName: an.student.full_name,
      parentPhone: an.parentPhone,
      lookupPin: an.lookupPin,
    }),
    true
  );

  // Khớp Họ tên + Mã PIN 6 ký tự (không phân biệt hoa/thường)
  assert.equal(
    reportLib.verifyParentLookupMatch({
      inputName: "Nguyễn Văn An",
      inputSecret: "a1b2c3",
      studentName: an.student.full_name,
      parentPhone: an.parentPhone,
      lookupPin: an.lookupPin,
    }),
    true
  );

  // Sai SĐT/PIN hoặc sai tên -> TỪ CHỐI tuyệt đối
  assert.equal(
    reportLib.verifyParentLookupMatch({
      inputName: "Nguyễn Văn An",
      inputSecret: "9999",
      studentName: an.student.full_name,
      parentPhone: an.parentPhone,
      lookupPin: an.lookupPin,
    }),
    false
  );
  assert.equal(
    reportLib.verifyParentLookupMatch({
      inputName: "Trần Thị Bình",
      inputSecret: "5678",
      studentName: an.student.full_name,
      parentPhone: an.parentPhone,
      lookupPin: an.lookupPin,
    }),
    false
  );

  // Dán nhanh danh sách SĐT từ Excel
  const pasted = reportLib.parsePastedParentPhones(
    "1. Nguyễn Văn An\t0912.345.678\nTrần Thị Bình - 0988777666",
    students
  );
  assert.equal(pasted.length, 2);
  assert.equal(pasted[0].phone, "0912345678");
  assert.equal(pasted[1].phone, "0988777666");

  // Tin nhắn gửi Nhóm Zalo chung 1 link
  const groupMsg = reportLib.buildZaloGroupLookupMessage({
    className: "8A1",
    schoolName: "THCS Nguyễn Du",
    teacherName: "Cô Lan",
    lookupUrl: "https://lophocso-beta.vercel.app/tra-cuu/cls-8a1",
    hasPhoneNumbers: true,
  });
  assert.ok(groupMsg.includes("LỚP 8A1"));
  assert.ok(groupMsg.includes("/tra-cuu/cls-8a1"));
  assert.ok(groupMsg.includes("4 số cuối SĐT"));

  // SSR trang tra cứu công khai KHÔNG lộ bất kỳ tên học sinh hay điểm nào trước khi xác thực
  const lookupHtml = renderToStaticMarkup(
    React.createElement(ParentClassLookup, {
      status: "ok",
      classInfo: {
        id: "cls-8a1",
        name: "8A1",
        grade: "Lớp 8",
        school_year: "2025-2026",
      },
      schoolName: "THCS Nguyễn Du",
      teacherName: "Cô Lan",
      hasPhoneNumbers: true,
    })
  );
  assert.ok(lookupHtml.includes("Tra cứu Phiếu nhận xét — Lớp 8A1"));
  assert.ok(lookupHtml.includes("Bảo mật riêng tư"));
  assert.equal(lookupHtml.includes("Nguyễn Văn An"), false);
  assert.equal(lookupHtml.includes("A1B2C3"), false);
});

