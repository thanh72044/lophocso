import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getPlanLimits,
  hasProAccess,
  resolveUserRole,
} from "@/lib/auth/permissions";
import { type StandardType } from "@/lib/exams/matrix";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import { generateExamVariants } from "@/lib/exams/shuffleExam";
import { buildExamDocxBuffer } from "@/lib/exams/exportExamDocx";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ExportRequestBody {
  variantCount?: number;
  startCode?: number;
  shuffleQuestions?: boolean;
  shuffleMcOptions?: boolean;
  shuffleTfStatements?: boolean;
  keepFirstCodeOriginal?: boolean;
  includeAnswerKey?: boolean;
  includeExplanations?: boolean;
}

function slugifyFilePart(input: string): string {
  const ascii = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii.slice(0, 60) || "de-kiem-tra";
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json(
      { error: "Mã đề thi không hợp lệ." },
      { status: 400 }
    );
  }

  let body: ExportRequestBody = {};
  try {
    body = (await request.json()) as ExportRequestBody;
  } catch {
    body = {};
  }

  const [{ data: profileData }, { data: examData }, { data: questionRows }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("exams")
        .select(
          "id, title, subject, grade, standard_type, duration_minutes, matrix_json"
        )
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

  if (!examData) {
    return NextResponse.json(
      { error: "Không tìm thấy hồ sơ đề thi này." },
      { status: 404 }
    );
  }

  const questions = (
    (questionRows as Record<string, unknown>[] | null) ?? []
  ).map(normalizeQuestionRow);

  if (questions.length === 0) {
    return NextResponse.json(
      {
        error:
          "Đề thi chưa có câu hỏi nào. Thầy cô hãy thêm câu hỏi hoặc dùng AI sinh câu trước khi trộn & xuất Word.",
      },
      { status: 400 }
    );
  }

  const profileRow = profileData as {
    full_name?: string | null;
    school_name?: string | null;
    role?: "teacher" | "admin";
    plan?: "free" | "pro";
  } | null;

  const access = {
    role: resolveUserRole(profileRow?.role, user.app_metadata),
    plan: profileRow?.plan ?? "free",
  };
  const isPro = hasProAccess(access);
  const limits = getPlanLimits(access);

  const requestedCount = Math.max(
    1,
    Math.floor(Number(body.variantCount) || 1)
  );
  if (requestedCount > limits.maxExamVariants) {
    return NextResponse.json(
      {
        error: `Gói Miễn phí hỗ trợ trộn tối đa ${limits.maxExamVariants} mã đề. Vui lòng chọn 1–${limits.maxExamVariants} mã đề hoặc nâng cấp gói Pro để trộn tới 12 mã đề sạch.`,
      },
      { status: 403 }
    );
  }

  const startCode = Number.isInteger(Number(body.startCode))
    ? Number(body.startCode)
    : 101;

  const variants = generateExamVariants(questions, {
    variantCount: requestedCount,
    startCode,
    shuffleQuestions: body.shuffleQuestions ?? true,
    shuffleMcOptions: body.shuffleMcOptions ?? true,
    shuffleTfStatements: body.shuffleTfStatements ?? true,
    keepFirstCodeOriginal: body.keepFirstCodeOriginal ?? requestedCount === 1,
  });

  const typedExam = examData as {
    title: string;
    subject: string | null;
    grade: string | null;
    standard_type: string;
    duration_minutes: number;
  };
  const standard: StandardType =
    typedExam.standard_type === "tt27" ? "tt27" : "cv7991";

  const buffer = await buildExamDocxBuffer(variants, {
    title: typedExam.title,
    subject: typedExam.subject ?? "",
    grade: typedExam.grade ?? "",
    schoolName: profileRow?.school_name ?? "",
    teacherName: profileRow?.full_name ?? "",
    durationMinutes: typedExam.duration_minutes ?? 45,
    standard,
    isPro,
    includeAnswerKey: body.includeAnswerKey ?? true,
    includeExplanations: body.includeExplanations ?? false,
  });

  const baseName = slugifyFilePart(typedExam.title || "de-kiem-tra");
  const fileName = `${baseName}-${requestedCount}-ma-de.docx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}

