import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveUserRole } from "@/lib/auth/permissions";
import { consumeAiCredit, getUserAiCredits } from "@/lib/ai/credits";
import { generateQuestionVariantWithGemini } from "@/lib/ai/gemini";
import type { StandardType } from "@/lib/exams/matrix";
import { normalizeQuestionRow } from "@/lib/exams/questions";

export const maxDuration = 60;

interface VariantRequestBody {
  questionId?: string;
  mode?: "replace" | "duplicate";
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

    const body = (await request.json().catch(() => ({}))) as VariantRequestBody;
    const questionId =
      typeof body.questionId === "string" ? body.questionId.trim() : "";
    if (!UUID_RE.test(questionId)) {
      return NextResponse.json(
        { error: "Mã câu hỏi không hợp lệ." },
        { status: 400 }
      );
    }
    const mode = body.mode === "duplicate" ? "duplicate" : "replace";

    const [{ data: profileData }, { data: questionRow }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("exam_questions")
        .select("*")
        .eq("id", questionId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (!questionRow) {
      return NextResponse.json(
        { error: "Không tìm thấy câu hỏi thuộc tài khoản của bạn." },
        { status: 404 }
      );
    }

    const original = normalizeQuestionRow(
      questionRow as Record<string, unknown>
    );

    const { data: examRow } = await supabase
      .from("exams")
      .select("subject, grade, standard_type")
      .eq("id", original.exam_id)
      .eq("user_id", user.id)
      .maybeSingle();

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

    const typedExam = examRow as {
      subject?: string | null;
      grade?: string | null;
      standard_type?: string | null;
    } | null;
    const standard: StandardType =
      typedExam?.standard_type === "tt27" ? "tt27" : "cv7991";

    const { question: variant, tokensUsed } =
      await generateQuestionVariantWithGemini({
        subject: typedExam?.subject ?? "",
        grade: typedExam?.grade ?? "",
        standard,
        original: {
          topic: original.topic ?? "Chủ đề chung",
          question_type: original.question_type,
          cognitive_level: original.cognitive_level,
          points: original.points,
          content: original.content,
          answer_data: original.answer_data,
          explanation: original.explanation ?? "",
        },
      });

    const creditRes = await consumeAiCredit({
      userId: user.id,
      isAdmin,
      action: "variant_question",
      tokensUsed,
    });
    if (!creditRes.ok) {
      return NextResponse.json(
        { error: creditRes.error ?? "Không đủ lượt AI." },
        { status: 402 }
      );
    }

    if (mode === "replace") {
      const { data: updated, error: updateErr } = await supabase
        .from("exam_questions")
        .update({
          topic: variant.topic,
          content: variant.content,
          answer_data: variant.answer_data,
          explanation: variant.explanation || null,
        })
        .eq("id", original.id)
        .eq("user_id", user.id)
        .select("*")
        .single();

      if (updateErr) {
        return NextResponse.json(
          { error: "Không cập nhật được câu hỏi: " + updateErr.message },
          { status: 500 }
        );
      }

      return NextResponse.json(
        {
          mode,
          question: normalizeQuestionRow(updated as Record<string, unknown>),
          remainingCredits: creditRes.remainingCredits,
          isAdmin,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    // mode === "duplicate": tạo thêm câu tương tự vào ngân hàng câu hỏi
    const { data: maxRow } = await supabase
      .from("exam_questions")
      .select("sort_order")
      .eq("exam_id", original.exam_id)
      .eq("user_id", user.id)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextSort =
      Number((maxRow as { sort_order?: number } | null)?.sort_order ?? 0) + 1;

    const { data: inserted, error: insertErr } = await supabase
      .from("exam_questions")
      .insert({
        exam_id: original.exam_id,
        user_id: user.id,
        topic: variant.topic,
        question_type: variant.question_type,
        cognitive_level: variant.cognitive_level,
        points: variant.points,
        content: variant.content,
        answer_data: variant.answer_data,
        explanation: variant.explanation || null,
        sort_order: nextSort,
      })
      .select("*")
      .single();

    if (insertErr) {
      return NextResponse.json(
        { error: "Không lưu được câu tương tự: " + insertErr.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        mode,
        question: normalizeQuestionRow(inserted as Record<string, unknown>),
        remainingCredits: creditRes.remainingCredits,
        isAdmin,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Đã có lỗi khi đổi số / tạo câu tương tự.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

