import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  normalizeBehaviorPoints,
  normalizeBehaviorReason,
  type BehaviorLogRow,
  type BehaviorStudentRow,
} from "@/lib/classes/behavior";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để xem bảng sao thi đua." },
        { status: 401 }
      );
    }

    const { id: classId } = await context.params;
    if (!UUID_RE.test(classId)) {
      return NextResponse.json(
        { error: "Mã lớp học không hợp lệ." },
        { status: 400 }
      );
    }

    const [{ data: classRow }, { data: studentRows }] = await Promise.all([
      supabase
        .from("classes")
        .select("id, name, grade, school_year")
        .eq("id", classId)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("students")
        .select("id, class_id, order_no, full_name, team_name, total_stars")
        .eq("class_id", classId)
        .eq("user_id", user.id)
        .order("order_no", { ascending: true })
        .order("full_name", { ascending: true }),
    ]);

    if (!classRow) {
      return NextResponse.json(
        { error: "Không tìm thấy lớp học này." },
        { status: 404 }
      );
    }

    const students = (studentRows as BehaviorStudentRow[] | null) ?? [];
    const studentIds = students.map((s) => s.id);

    let logs: BehaviorLogRow[] = [];
    if (studentIds.length > 0) {
      const { data: logRows } = await supabase
        .from("behavior_logs")
        .select("id, student_id, points, reason, created_at")
        .eq("user_id", user.id)
        .in("student_id", studentIds)
        .order("created_at", { ascending: false })
        .limit(150);
      logs = (logRows as BehaviorLogRow[] | null) ?? [];
    }

    return NextResponse.json({
      classInfo: classRow,
      students,
      logs,
    });
  } catch (err) {
    console.error("GET /api/classes/[id]/behavior error:", err);
    return NextResponse.json(
      { error: "Không thể tải dữ liệu bảng sao thi đua." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để chấm sao thi đua." },
        { status: 401 }
      );
    }

    const { id: classId } = await context.params;
    if (!UUID_RE.test(classId)) {
      return NextResponse.json(
        { error: "Mã lớp học không hợp lệ." },
        { status: 400 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      studentIds?: unknown;
      points?: unknown;
      reason?: unknown;
    };

    const points = normalizeBehaviorPoints(body.points);
    if (points === null) {
      return NextResponse.json(
        { error: "Điểm cộng/trừ phải là số nguyên từ -10 đến +10 (khác 0)." },
        { status: 400 }
      );
    }

    const reason = normalizeBehaviorReason(body.reason);
    if (!reason) {
      return NextResponse.json(
        { error: "Vui lòng chọn hoặc nhập lý do cộng/trừ sao." },
        { status: 400 }
      );
    }

    const rawIds = Array.isArray(body.studentIds) ? body.studentIds : [];
    const uniqueStudentIds = Array.from(
      new Set(
        rawIds.filter(
          (item): item is string =>
            typeof item === "string" && UUID_RE.test(item)
        )
      )
    );

    if (uniqueStudentIds.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất 1 học sinh để chấm sao." },
        { status: 400 }
      );
    }

    // Kiểm tra học sinh đều thuộc đúng lớp & giáo viên này (RLS + filter kép)
    const { data: targetStudents, error: fetchErr } = await supabase
      .from("students")
      .select("id, total_stars")
      .eq("class_id", classId)
      .eq("user_id", user.id)
      .in("id", uniqueStudentIds);

    if (fetchErr || !targetStudents || targetStudents.length === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy học sinh hợp lệ trong lớp này." },
        { status: 404 }
      );
    }

    const typedTargets = targetStudents as Array<{
      id: string;
      total_stars: number;
    }>;

    const logsPayload = typedTargets.map((st) => ({
      student_id: st.id,
      user_id: user.id,
      points,
      reason,
    }));

    const { data: insertedLogs, error: insertErr } = await supabase
      .from("behavior_logs")
      .insert(logsPayload)
      .select("id, student_id, points, reason, created_at");

    if (insertErr || !insertedLogs) {
      return NextResponse.json(
        { error: "Không thể lưu lịch sử chấm sao lúc này." },
        { status: 500 }
      );
    }

    // Cập nhật tổng sao (total_stars) cho từng học sinh vừa chấm
    const updatedStudents: Array<{ id: string; total_stars: number }> = [];
    for (const st of typedTargets) {
      const nextStars = (Number(st.total_stars) || 0) + points;
      const { error: updErr } = await supabase
        .from("students")
        .update({ total_stars: nextStars })
        .eq("id", st.id)
        .eq("user_id", user.id);

      if (!updErr) {
        updatedStudents.push({ id: st.id, total_stars: nextStars });
      }
    }

    return NextResponse.json({
      createdLogs: insertedLogs as BehaviorLogRow[],
      updatedStudents,
    });
  } catch (err) {
    console.error("POST /api/classes/[id]/behavior error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi chấm sao thi đua." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để hoàn tác lượt chấm sao." },
        { status: 401 }
      );
    }

    const { id: classId } = await context.params;
    if (!UUID_RE.test(classId)) {
      return NextResponse.json(
        { error: "Mã lớp học không hợp lệ." },
        { status: 400 }
      );
    }

    const url = new URL(request.url);
    const logId = (url.searchParams.get("logId") ?? "").trim();
    if (!UUID_RE.test(logId)) {
      return NextResponse.json(
        { error: "Mã lượt chấm sao không hợp lệ." },
        { status: 400 }
      );
    }

    const { data: logRow } = await supabase
      .from("behavior_logs")
      .select("id, student_id, points")
      .eq("id", logId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!logRow) {
      return NextResponse.json(
        { error: "Không tìm thấy lượt chấm sao này." },
        { status: 404 }
      );
    }

    const typedLog = logRow as { id: string; student_id: string; points: number };

    // Bảo đảm học sinh thuộc đúng lớp đang thao tác
    const { data: studentRow } = await supabase
      .from("students")
      .select("id, total_stars")
      .eq("id", typedLog.student_id)
      .eq("class_id", classId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!studentRow) {
      return NextResponse.json(
        { error: "Lượt chấm sao này không thuộc lớp hiện tại." },
        { status: 403 }
      );
    }

    const { error: delErr } = await supabase
      .from("behavior_logs")
      .delete()
      .eq("id", typedLog.id)
      .eq("user_id", user.id);

    if (delErr) {
      return NextResponse.json(
        { error: "Không thể hoàn tác lượt chấm sao này." },
        { status: 500 }
      );
    }

    const nextStars =
      (Number((studentRow as { total_stars: number }).total_stars) || 0) -
      (Number(typedLog.points) || 0);

    await supabase
      .from("students")
      .update({ total_stars: nextStars })
      .eq("id", typedLog.student_id)
      .eq("user_id", user.id);

    return NextResponse.json({
      deletedLogId: typedLog.id,
      studentId: typedLog.student_id,
      newTotalStars: nextStars,
    });
  } catch (err) {
    console.error("DELETE /api/classes/[id]/behavior error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi hoàn tác lượt chấm sao." },
      { status: 500 }
    );
  }
}

