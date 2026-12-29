import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  buildRuleBasedStudentComment,
  type CommentTone,
} from "@/lib/reports/parentReport";
import {
  loadClassReportsForTeacher,
  saveStudentParentComment,
  type ReportClassRow,
} from "@/lib/reports/parentReportServer";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tạo & lưu nhận xét hàng loạt bằng mẫu thông minh (0đ AI) cho toàn bộ học sinh trong lớp
 * dựa trên sao thi đua & điểm thi Online/Giấy thật của từng em.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để tạo nhận xét hàng loạt." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      classId?: string;
      tone?: CommentTone;
      overwriteExisting?: boolean;
    };

    const classId = typeof body.classId === "string" ? body.classId.trim() : "";
    if (!UUID_RE.test(classId)) {
      return NextResponse.json(
        { error: "Mã lớp học không hợp lệ." },
        { status: 400 }
      );
    }

    const tone: CommentTone =
      body.tone === "trang_trong" || body.tone === "khich_le"
        ? body.tone
        : "than_thien";
    const overwriteExisting = Boolean(body.overwriteExisting);

    const { data: classRow } = await supabase
      .from("classes")
      .select("id, name, grade, school_year")
      .eq("id", classId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!classRow) {
      return NextResponse.json(
        { error: "Không tìm thấy lớp học này." },
        { status: 404 }
      );
    }

    const cls = classRow as ReportClassRow;
    const reports = await loadClassReportsForTeacher(supabase, user.id, cls);

    const targets = reports.filter(
      (r) => overwriteExisting || !r.savedComment.trim()
    );

    if (targets.length === 0) {
      return NextResponse.json({
        generatedCount: 0,
        commentsByStudent: {},
        message: "Tất cả học sinh trong lớp đều đã có lời nhận xét rồi.",
      });
    }

    const savedPairs = await Promise.all(
      targets.map(async (bundle) => {
        const draft = buildRuleBasedStudentComment({
          bundle,
          className: cls.name,
          tone,
        });
        const saved = await saveStudentParentComment({
          supabase,
          userId: user.id,
          studentId: bundle.student.id,
          comment: draft,
        });
        return [bundle.student.id, saved] as const;
      })
    );

    const commentsByStudent: Record<
      string,
      { comment: string; updatedAt: string | null }
    > = {};
    for (const [stId, saved] of savedPairs) {
      commentsByStudent[stId] = saved;
    }

    return NextResponse.json({
      generatedCount: savedPairs.length,
      commentsByStudent,
    });
  } catch (err) {
    console.error("POST /api/reports/batch-comments error:", err);
    return NextResponse.json(
      { error: "Không thể tạo nhận xét hàng loạt lúc này." },
      { status: 500 }
    );
  }
}

