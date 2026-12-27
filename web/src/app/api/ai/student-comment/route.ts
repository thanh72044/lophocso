import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveUserRole } from "@/lib/auth/permissions";
import { consumeAiCredit, getUserAiCredits } from "@/lib/ai/credits";
import { generateStudentCommentWithGemini } from "@/lib/ai/gemini";
import type { CommentTone } from "@/lib/reports/parentReport";
import {
  loadClassReportsForTeacher,
  saveStudentParentComment,
  type ReportClassRow,
} from "@/lib/reports/parentReportServer";

export const maxDuration = 60;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      studentId?: string;
      tone?: CommentTone;
      extraNote?: string;
    };

    const studentId =
      typeof body.studentId === "string" ? body.studentId.trim() : "";
    if (!UUID_RE.test(studentId)) {
      return NextResponse.json(
        { error: "Mã học sinh không hợp lệ." },
        { status: 400 }
      );
    }

    const tone: CommentTone =
      body.tone === "trang_trong" || body.tone === "khich_le"
        ? body.tone
        : "than_thien";
    const extraNote =
      typeof body.extraNote === "string" ? body.extraNote.trim().slice(0, 300) : "";

    const [{ data: profileData }, { data: studentRow }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("students")
        .select("id, class_id, full_name")
        .eq("id", studentId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (!studentRow) {
      return NextResponse.json(
        { error: "Không tìm thấy học sinh thuộc tài khoản của bạn." },
        { status: 404 }
      );
    }

    const typedStudent = studentRow as {
      id: string;
      class_id: string;
      full_name: string;
    };

    const { data: classRow } = await supabase
      .from("classes")
      .select("id, name, grade, school_year")
      .eq("id", typedStudent.class_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!classRow) {
      return NextResponse.json(
        { error: "Không tìm thấy thông tin lớp học." },
        { status: 404 }
      );
    }

    const role = resolveUserRole(
      (profileData as { role?: string | null } | null)?.role,
      user.app_metadata
    );
    const isAdmin = role === "admin";

    if (!isAdmin) {
      const currentCredits = await getUserAiCredits(user.id);
      if (currentCredits <= 0) {
        return NextResponse.json(
          {
            error:
              "Bạn đã hết lượt AI. Hãy dùng nút 'Tạo mẫu nhanh (0đ AI)' hoặc nạp thêm lượt AI nhé.",
          },
          { status: 402 }
        );
      }
    }

    const cls = classRow as ReportClassRow;
    const bundles = await loadClassReportsForTeacher(supabase, user.id, cls);
    const bundle = bundles.find((b) => b.student.id === studentId);
    if (!bundle) {
      return NextResponse.json(
        { error: "Không tổng hợp được hồ sơ học sinh này." },
        { status: 404 }
      );
    }

    const teacherName =
      (profileData as { full_name?: string | null } | null)?.full_name?.trim() ??
      "";

    const { comment, tokensUsed } = await generateStudentCommentWithGemini({
      studentName: bundle.student.full_name,
      className: cls.name,
      grade: cls.grade ?? "",
      teacherName,
      totalStars: bundle.behavior.totalStars,
      positiveCount: bundle.behavior.positiveCount,
      negativeCount: bundle.behavior.negativeCount,
      positiveReasons: bundle.behavior.recentPositiveReasons,
      negativeReasons: bundle.behavior.recentNegativeReasons,
      examCount: bundle.exams.count,
      averageScore: bundle.exams.averageScore,
      recentExamLines: bundle.exams.recentSubmissions.map(
        (s) => `${s.exam_title}: ${s.score}/10`
      ),
      tone,
      extraNote,
    });

    const creditRes = await consumeAiCredit({
      userId: user.id,
      isAdmin,
      action: "student_comment",
      tokensUsed,
    });
    if (!creditRes.ok) {
      return NextResponse.json(
        { error: creditRes.error ?? "Không đủ lượt AI." },
        { status: 402 }
      );
    }

    // Tự động lưu luôn lời nhận xét vừa sinh để giáo viên không bị mất khi chuyển em khác
    const saved = await saveStudentParentComment({
      supabase,
      userId: user.id,
      studentId,
      comment,
    });

    return NextResponse.json(
      {
        comment: saved.comment,
        updatedAt: saved.updatedAt,
        remainingCredits: creditRes.remainingCredits,
        isAdmin,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("POST /api/ai/student-comment error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Không thể gọi AI gợi ý nhận xét lúc này.",
      },
      { status: 500 }
    );
  }
}

