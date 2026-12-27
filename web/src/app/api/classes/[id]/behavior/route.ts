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
        .neq("points", 0)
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

    // Thực thi song song INSERT nhật ký + cập nhật total_stars cho toàn bộ học sinh mục tiêu
    const [insertRes, ...updateResults] = await Promise.all([
      supabase
        .from("behavior_logs")
        .insert(logsPayload)
        .select("id, student_id, points, reason, created_at"),
      ...typedTargets.map(async (st) => {
        const nextStars = (Number(st.total_stars) || 0) + points;
        const { error: updErr } = await supabase
          .from("students")
          .update({ total_stars: nextStars })
          .eq("id", st.id)
          .eq("user_id", user.id);
        return updErr ? null : { id: st.id, total_stars: nextStars };
      }),
    ]);

    if (insertRes.error || !insertRes.data) {
      return NextResponse.json(
        { error: "Không thể lưu lịch sử chấm sao lúc này." },
        { status: 500 }
      );
    }

    const updatedStudents = updateResults.filter(
      (item): item is { id: string; total_stars: number } => item !== null
    );

    return NextResponse.json({
      createdLogs: insertRes.data as BehaviorLogRow[],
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

    // Hỗ trợ hoàn tác 1 log (?logId=...) hoặc nhiều log cùng lúc (?logIds=id1,id2,...) trong 1 request duy nhất
    const url = new URL(request.url);
    const singleId = (url.searchParams.get("logId") ?? "").trim();
    const multiRaw = (url.searchParams.get("logIds") ?? "").trim();
    const candidateIds = [
      ...(singleId ? [singleId] : []),
      ...(multiRaw ? multiRaw.split(",").map((s) => s.trim()) : []),
    ];
    const logIds = Array.from(
      new Set(candidateIds.filter((id) => UUID_RE.test(id)))
    );

    if (logIds.length === 0) {
      return NextResponse.json(
        { error: "Mã lượt chấm sao không hợp lệ." },
        { status: 400 }
      );
    }

    const { data: logRows } = await supabase
      .from("behavior_logs")
      .select("id, student_id, points")
      .eq("user_id", user.id)
      .in("id", logIds);

    const typedLogs =
      (logRows as Array<{
        id: string;
        student_id: string;
        points: number;
      }> | null) ?? [];

    if (typedLogs.length === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy lượt chấm sao này." },
        { status: 404 }
      );
    }

    const studentIds = Array.from(new Set(typedLogs.map((l) => l.student_id)));
    const { data: studentRows } = await supabase
      .from("students")
      .select("id, total_stars")
      .eq("class_id", classId)
      .eq("user_id", user.id)
      .in("id", studentIds);

    const validStudentMap = new Map(
      (
        (studentRows as Array<{ id: string; total_stars: number }> | null) ?? []
      ).map((s) => [s.id, Number(s.total_stars) || 0])
    );

    const validLogs = typedLogs.filter((l) => validStudentMap.has(l.student_id));
    if (validLogs.length === 0) {
      return NextResponse.json(
        { error: "Lượt chấm sao này không thuộc lớp hiện tại." },
        { status: 403 }
      );
    }

    // Gom tổng điểm cần hoàn tác theo từng học sinh
    const revertDeltaByStudent = new Map<string, number>();
    for (const log of validLogs) {
      revertDeltaByStudent.set(
        log.student_id,
        (revertDeltaByStudent.get(log.student_id) ?? 0) +
          (Number(log.points) || 0)
      );
    }

    const validLogIds = validLogs.map((l) => l.id);

    // Chạy song song DELETE nhật ký + cập nhật lại total_stars cho các học sinh liên quan
    const [delRes, ...studentUpdates] = await Promise.all([
      supabase
        .from("behavior_logs")
        .delete()
        .eq("user_id", user.id)
        .in("id", validLogIds),
      ...Array.from(revertDeltaByStudent.entries()).map(
        async ([studentId, delta]) => {
          const currentStars = validStudentMap.get(studentId) ?? 0;
          const nextStars = currentStars - delta;
          const { error: updErr } = await supabase
            .from("students")
            .update({ total_stars: nextStars })
            .eq("id", studentId)
            .eq("user_id", user.id);
          return updErr ? null : { id: studentId, total_stars: nextStars };
        }
      ),
    ]);

    if (delRes.error) {
      return NextResponse.json(
        { error: "Không thể hoàn tác lượt chấm sao này." },
        { status: 500 }
      );
    }

    const updatedStudents = studentUpdates.filter(
      (item): item is { id: string; total_stars: number } => item !== null
    );
    const firstUpdated = updatedStudents[0];

    return NextResponse.json({
      deletedLogId: validLogIds[0],
      deletedLogIds: validLogIds,
      studentId: firstUpdated?.id ?? null,
      newTotalStars: firstUpdated?.total_stars ?? null,
      updatedStudents,
    });
  } catch (err) {
    console.error("DELETE /api/classes/[id]/behavior error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi hoàn tác lượt chấm sao." },
      { status: 500 }
    );
  }
}
