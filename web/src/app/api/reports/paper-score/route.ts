import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  PAPER_SCORE_PREFIX,
  encodePaperScoreReason,
  parsePaperScoreValue,
  type ReportSubmissionRow,
} from "@/lib/reports/parentReport";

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
        { error: "Vui lòng đăng nhập để nhập điểm thi giấy." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      studentId?: string;
      title?: string;
      score?: unknown;
      examDate?: string;
    };

    const studentId =
      typeof body.studentId === "string" ? body.studentId.trim() : "";
    if (!UUID_RE.test(studentId)) {
      return NextResponse.json(
        { error: "Mã học sinh không hợp lệ." },
        { status: 400 }
      );
    }

    const title =
      typeof body.title === "string"
        ? body.title.trim().replace(/\s+/g, " ").slice(0, 100)
        : "";
    if (title.length < 2) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên bài kiểm tra (VD: Kiểm tra 15 phút - Giấy)." },
        { status: 400 }
      );
    }

    const score = parsePaperScoreValue(body.score);
    if (score === null) {
      return NextResponse.json(
        { error: "Điểm số phải nằm trong khoảng từ 0 đến 10 (VD: 8,5)." },
        { status: 400 }
      );
    }

    const rawDate = typeof body.examDate === "string" ? body.examDate.trim() : "";
    const examDate =
      rawDate && !Number.isNaN(Date.parse(rawDate))
        ? new Date(rawDate).toISOString()
        : new Date().toISOString();

    const { data: studentRow } = await supabase
      .from("students")
      .select("id, full_name, class_id")
      .eq("id", studentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!studentRow) {
      return NextResponse.json(
        { error: "Không tìm thấy học sinh thuộc tài khoản của bạn." },
        { status: 404 }
      );
    }

    const typedStudent = studentRow as {
      id: string;
      full_name: string;
      class_id: string;
    };

    const { data: classRow } = await supabase
      .from("classes")
      .select("name")
      .eq("id", typedStudent.class_id)
      .maybeSingle();

    const { data: inserted, error: insertErr } = await supabase
      .from("behavior_logs")
      .insert({
        student_id: typedStudent.id,
        user_id: user.id,
        points: 0,
        reason: encodePaperScoreReason({ title, score, examDate }),
      })
      .select("id, created_at")
      .single();

    if (insertErr || !inserted) {
      return NextResponse.json(
        { error: "Không thể lưu điểm thi giấy lúc này." },
        { status: 500 }
      );
    }

    const entry: ReportSubmissionRow = {
      id: String(inserted.id),
      exam_id: "paper",
      exam_title: title,
      exam_subject: null,
      mode: "paper_exam",
      student_name: typedStudent.full_name,
      class_name: (classRow as { name?: string } | null)?.name ?? null,
      score,
      submitted_at: examDate,
    };

    return NextResponse.json({ entry });
  } catch (err) {
    console.error("POST /api/reports/paper-score error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi lưu điểm thi giấy." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để xóa điểm thi giấy." },
        { status: 401 }
      );
    }

    const url = new URL(request.url);
    const entryId = (url.searchParams.get("entryId") ?? "").trim();
    if (!UUID_RE.test(entryId)) {
      return NextResponse.json(
        { error: "Mã điểm thi giấy không hợp lệ." },
        { status: 400 }
      );
    }

    const { error: delErr } = await supabase
      .from("behavior_logs")
      .delete()
      .eq("id", entryId)
      .eq("user_id", user.id)
      .eq("points", 0)
      .like("reason", `${PAPER_SCORE_PREFIX}%`);

    if (delErr) {
      return NextResponse.json(
        { error: "Không thể xóa điểm thi giấy này." },
        { status: 500 }
      );
    }

    return NextResponse.json({ deleted: true, entryId });
  } catch (err) {
    console.error("DELETE /api/reports/paper-score error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi xóa điểm thi giấy." },
      { status: 500 }
    );
  }
}

