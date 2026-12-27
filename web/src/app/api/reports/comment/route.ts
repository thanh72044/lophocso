import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { saveStudentParentComment } from "@/lib/reports/parentReportServer";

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
        { error: "Vui lòng đăng nhập để lưu lời nhận xét." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      studentId?: string;
      comment?: string;
    };

    const studentId =
      typeof body.studentId === "string" ? body.studentId.trim() : "";
    if (!UUID_RE.test(studentId)) {
      return NextResponse.json(
        { error: "Mã học sinh không hợp lệ." },
        { status: 400 }
      );
    }

    const { data: studentRow } = await supabase
      .from("students")
      .select("id")
      .eq("id", studentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!studentRow) {
      return NextResponse.json(
        { error: "Không tìm thấy học sinh thuộc tài khoản của bạn." },
        { status: 404 }
      );
    }

    const saved = await saveStudentParentComment({
      supabase,
      userId: user.id,
      studentId,
      comment: typeof body.comment === "string" ? body.comment : "",
    });

    return NextResponse.json(saved);
  } catch (err) {
    console.error("POST /api/reports/comment error:", err);
    return NextResponse.json(
      { error: "Không thể lưu lời nhận xét lúc này." },
      { status: 500 }
    );
  }
}

