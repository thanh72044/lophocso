import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { saveClassParentPhones } from "@/lib/reports/parentReportServer";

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
        { error: "Vui lòng đăng nhập để lưu SĐT phụ huynh." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      classId?: string;
      entries?: Array<{ studentId?: string; phone?: string }>;
    };

    const classId = typeof body.classId === "string" ? body.classId.trim() : "";
    if (!UUID_RE.test(classId)) {
      return NextResponse.json(
        { error: "Mã lớp học không hợp lệ." },
        { status: 400 }
      );
    }

    const rawEntries = Array.isArray(body.entries) ? body.entries : [];
    const candidateIds = Array.from(
      new Set(
        rawEntries
          .map((e) => (typeof e?.studentId === "string" ? e.studentId.trim() : ""))
          .filter((id) => UUID_RE.test(id))
      )
    );

    if (candidateIds.length === 0) {
      return NextResponse.json(
        { error: "Không có học sinh hợp lệ để cập nhật SĐT." },
        { status: 400 }
      );
    }

    // Xác minh toàn bộ học sinh đều thuộc đúng lớp & tài khoản giáo viên
    const { data: validStudents } = await supabase
      .from("students")
      .select("id")
      .eq("class_id", classId)
      .eq("user_id", user.id)
      .in("id", candidateIds);

    const validIdSet = new Set(
      ((validStudents as Array<{ id: string }> | null) ?? []).map((s) => s.id)
    );

    const validEntries = rawEntries
      .filter(
        (e): e is { studentId: string; phone?: string } =>
          typeof e?.studentId === "string" && validIdSet.has(e.studentId.trim())
      )
      .map((e) => ({
        studentId: e.studentId.trim(),
        phone: typeof e.phone === "string" ? e.phone : "",
      }));

    if (validEntries.length === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy học sinh thuộc lớp này." },
        { status: 404 }
      );
    }

    const phonesByStudent = await saveClassParentPhones({
      supabase,
      userId: user.id,
      entries: validEntries,
    });

    const savedNonEmptyCount = Object.values(phonesByStudent).filter(Boolean).length;

    return NextResponse.json({
      updatedCount: validEntries.length,
      savedNonEmptyCount,
      phonesByStudent,
    });
  } catch (err) {
    console.error("POST /api/reports/parent-phones error:", err);
    return NextResponse.json(
      { error: "Không thể lưu danh sách SĐT phụ huynh lúc này." },
      { status: 500 }
    );
  }
}

