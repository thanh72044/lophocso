import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveUserRole } from "@/lib/auth/permissions";
import { consumeAiCredit, getUserAiCredits } from "@/lib/ai/credits";
import { generateQuestionsWithGemini } from "@/lib/ai/gemini";
import {
  normalizeLoadedMatrix,
  round2,
  type CognitiveLevel,
  type QuestionType,
  type StandardType,
} from "@/lib/exams/matrix";
import {
  calculateQuestionBankStats,
  normalizeCognitiveLevel,
  normalizeQuestionRow,
  normalizeQuestionType,
  type MatrixQuestionSlot,
} from "@/lib/exams/questions";

export const maxDuration = 60;

interface GenerateRequestBody {
  examId?: string;
  mode?: "missing" | "custom";
  batchSize?: number;
  subject?: string;
  grade?: string;
  textbook?: string;
  styleTags?: string[];
  topic?: string;
  questionType?: QuestionType;
  cognitiveLevel?: CognitiveLevel;
  points?: number;
  extraPrompt?: string;
}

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

    const body = (await request.json().catch(() => ({}))) as GenerateRequestBody;
    const examId = typeof body.examId === "string" ? body.examId.trim() : "";
    if (!UUID_RE.test(examId)) {
      return NextResponse.json(
        { error: "Mã đề thi không hợp lệ." },
        { status: 400 }
      );
    }

    const [{ data: profileData }, { data: examData }, { data: existingRows }] =
      await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase
          .from("exams")
          .select("id, title, subject, grade, standard_type, matrix_json")
          .eq("id", examId)
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("exam_questions")
          .select("*")
          .eq("exam_id", examId)
          .eq("user_id", user.id)
          .order("sort_order", { ascending: true }),
      ]);

    if (!examData) {
      return NextResponse.json(
        { error: "Không tìm thấy hồ sơ đề thi thuộc tài khoản của bạn." },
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
              "Bạn đã hết lượt AI miễn phí. Vui lòng nạp thêm lượt hoặc nâng cấp gói Pro để tiếp tục.",
          },
          { status: 402 }
        );
      }
    }

    const typedExam = examData as {
      id: string;
      title: string;
      subject: string | null;
      grade: string | null;
      standard_type: string;
      matrix_json: unknown;
    };
    const standard: StandardType =
      typedExam.standard_type === "tt27" ? "tt27" : "cv7991";
    const matrix = normalizeLoadedMatrix(typedExam.matrix_json, standard);
    const existingQuestions = (
      (existingRows as Record<string, unknown>[] | null) ?? []
    ).map(normalizeQuestionRow);

    const requestedBatch = Math.min(
      8,
      Math.max(1, Math.floor(Number(body.batchSize) || 8))
    );
    const mode = body.mode === "custom" ? "custom" : "missing";
    const effectiveGrade =
      (typeof body.grade === "string" && body.grade.trim()) ||
      typedExam.grade ||
      "";
    const effectiveSubject =
      (typeof body.subject === "string" && body.subject.trim()) ||
      typedExam.subject ||
      "";
    const textbook =
      typeof body.textbook === "string" ? body.textbook.trim() : "";
    const styleTags = Array.isArray(body.styleTags)
      ? body.styleTags
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean)
          .slice(0, 5)
      : [];

    const combinedGuidanceParts: string[] = [];
    if (textbook && textbook !== "Chung theo Chương trình GDPT 2018") {
      combinedGuidanceParts.push(`Bám sát bộ sách giáo khoa: ${textbook}.`);
    }
    if (styleTags.length > 0) {
      combinedGuidanceParts.push(`Định hướng câu hỏi: ${styleTags.join(", ")}.`);
    }
    if (typeof body.extraPrompt === "string" && body.extraPrompt.trim()) {
      combinedGuidanceParts.push(body.extraPrompt.trim());
    }

    let slots: MatrixQuestionSlot[] = [];
    if (mode === "missing") {
      const stats = calculateQuestionBankStats(existingQuestions, matrix);
      if (stats.missingSlots.length === 0) {
        return NextResponse.json(
          {
            error:
              "Đề thi đã đủ toàn bộ số câu theo Ma trận. Hãy chuyển sang chế độ 'Sinh tùy chỉnh' nếu muốn bổ sung thêm câu dự phòng.",
          },
          { status: 400 }
        );
      }
      slots = stats.missingSlots.slice(0, requestedBatch);
    } else {
      const qType = normalizeQuestionType(body.questionType);
      const level = normalizeCognitiveLevel(body.cognitiveLevel);
      const topicName =
        (typeof body.topic === "string" && body.topic.trim()) ||
        matrix.topics[0]?.topic.trim() ||
        effectiveSubject ||
        "Chủ đề chung";
      const matchedRow = matrix.topics.find(
        (row) => row.topic.trim() === topicName
      );
      const rawPts = Number(body.points);
      const points =
        Number.isFinite(rawPts) && rawPts > 0 && rawPts <= 10
          ? round2(rawPts)
          : round2(matrix.pointsPerQuestion[qType] || 0.25);

      slots = Array.from({ length: requestedBatch }, () => ({
        topic: topicName,
        contentFocus: matchedRow?.content.trim() || topicName,
        requirement: matchedRow?.requirements[level]?.trim() || "",
        question_type: qType,
        cognitive_level: level,
        points,
      }));
    }

    const { questions: generated, tokensUsed } =
      await generateQuestionsWithGemini({
        title: typedExam.title,
        subject: effectiveSubject,
        grade: effectiveGrade,
        standard,
        slots,
        extraPrompt: combinedGuidanceParts.join(" ") || undefined,
        existingStems: existingQuestions.map((q) => q.content),
      });

    // Chỉ trừ lượt AI sau khi Gemini đã sinh thành công câu hỏi hợp lệ
    const creditRes = await consumeAiCredit({
      userId: user.id,
      isAdmin,
      action: "generate_questions",
      tokensUsed,
    });
    if (!creditRes.ok) {
      return NextResponse.json(
        { error: creditRes.error ?? "Không đủ lượt AI." },
        { status: 402 }
      );
    }

    const maxSort = existingQuestions.reduce(
      (max, q) => Math.max(max, q.sort_order),
      0
    );
    const rowsToInsert = generated.map((item, idx) => ({
      exam_id: examId,
      user_id: user.id,
      topic: item.topic,
      question_type: item.question_type,
      cognitive_level: item.cognitive_level,
      points: item.points,
      content: item.content,
      answer_data: item.answer_data,
      explanation: item.explanation || null,
      sort_order: maxSort + idx + 1,
    }));

    const { data: insertedRows, error: insertError } = await supabase
      .from("exam_questions")
      .insert(rowsToInsert)
      .select("*");

    if (insertError) {
      return NextResponse.json(
        { error: "AI đã sinh xong nhưng không lưu được vào database: " + insertError.message },
        { status: 500 }
      );
    }

    const savedQuestions = (
      (insertedRows as Record<string, unknown>[] | null) ?? []
    ).map(normalizeQuestionRow);

    return NextResponse.json(
      {
        questions: savedQuestions,
        remainingCredits: creditRes.remainingCredits,
        isAdmin,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Đã có lỗi khi gọi Trợ lý AI sinh câu hỏi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

