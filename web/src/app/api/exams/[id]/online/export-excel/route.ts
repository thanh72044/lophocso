import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasProAccess, resolveUserRole } from "@/lib/auth/permissions";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import { buildHomeworkExcelBuffer } from "@/lib/exams/onlineHomework";
import {
  fetchHomeworkSubmissions,
  findHomeworkSession,
} from "@/lib/exams/onlineHomeworkServer";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeAsciiFilename(input: string): string {
  const ascii = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9-_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return ascii || "Bang_diem_thi_Online";
}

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
        { error: "Vui lòng đăng nhập để xuất bảng điểm Excel." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json(
        { error: "Mã đề thi không hợp lệ." },
        { status: 400 }
      );
    }

    const [{ data: profileData }, { data: examData }, { data: questionRows }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("role, plan")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("exams")
          .select("id, title, subject, grade")
          .eq("id", id)
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("exam_questions")
          .select("*")
          .eq("exam_id", id)
          .eq("user_id", user.id)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
      ]);

    const role = resolveUserRole(
      (profileData as { role?: string | null } | null)?.role,
      user.app_metadata
    );
    const plan =
      (profileData as { plan?: "free" | "pro" | null } | null)?.plan ?? "free";

    // Khóa xuất Excel bảng điểm với gói Miễn phí theo đúng quy tắc Freemium
    if (!hasProAccess({ role, plan })) {
      return NextResponse.json(
        {
          error:
            "Tính năng xuất bảng điểm Excel (.xlsx) thuộc gói Pro. Vui lòng nâng cấp để tải bảng điểm chi tiết và phân tích câu sai.",
        },
        { status: 403 }
      );
    }

    if (!examData) {
      return NextResponse.json(
        { error: "Không tìm thấy đề thi này." },
        { status: 404 }
      );
    }

    const questions = (
      (questionRows as Record<string, unknown>[] | null) ?? []
    ).map(normalizeQuestionRow);

    const admin = createAdminClient();
    const session = await findHomeworkSession(admin, id);
    const submissions = session
      ? await fetchHomeworkSubmissions(admin, session.id)
      : [];

    const buffer = await buildHomeworkExcelBuffer({
      examTitle: String(examData.title ?? "Đề thi Online"),
      subject: String(examData.subject ?? ""),
      grade: String(examData.grade ?? ""),
      questions,
      submissions,
    });

    const asciiName = `${sanitizeAsciiFilename(String(examData.title ?? ""))}_BangDiem.xlsx`;
    const utf8Name = encodeURIComponent(
      `${String(examData.title ?? "BangDiem").trim()} - Bảng điểm.xlsx`
    );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${utf8Name}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/exams/[id]/online/export-excel error:", err);
    return NextResponse.json(
      { error: "Không thể tạo file Excel bảng điểm lúc này." },
      { status: 500 }
    );
  }
}

