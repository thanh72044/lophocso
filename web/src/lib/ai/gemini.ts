import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import {
  QUESTION_TYPE_LABELS,
  getCognitiveLabels,
  round2,
  type CognitiveLevel,
  type QuestionType,
  type StandardType,
} from "@/lib/exams/matrix";
import {
  normalizeAnswerData,
  normalizeCognitiveLevel,
  normalizeQuestionType,
  validateQuestionDraft,
  type MatrixQuestionSlot,
  type QuestionDraftInput,
} from "@/lib/exams/questions";

const GEMINI_MODEL_CANDIDATES: readonly {
  model: string;
  thinkingLevel: ThinkingLevel;
}[] = [
  { model: "gemini-3.5-flash-lite", thinkingLevel: ThinkingLevel.LOW },
  { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
  { model: "gemini-3.8-flash", thinkingLevel: ThinkingLevel.LOW },
] as const;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Chưa cấu hình GEMINI_API_KEY trên server. Vui lòng kiểm tra biến môi trường."
    );
  }
  return new GoogleGenAI({ apiKey });
}

/** Sửa lỗi phổ biến của LLM khi viết LaTeX (\cdot, \sqrt, \frac...) bằng 1 dấu \ trong chuỗi JSON. */
function repairLatexEscapesInJson(input: string): string {
  // 1) Mọi \ không thuộc escape hợp lệ của JSON (", \, /, b, f, n, r, t, uXXXX) -> nhân đôi thành \\
  let repaired = input.replace(
    /\\(?!["\\/bfnrtu]|u[0-9a-fA-F]{4})/g,
    "\\\\"
  );
  // 2) Sửa riêng các lệnh LaTeX bắt đầu bằng f, t, b, r, n dễ bị nuốt thành control char trong JSON
  repaired = repaired.replace(
    /(?<!\\)\\(frac|forall|flat|times|text|textbf|textit|tan|theta|triangle|to|top|tilde|tau|begin|beta|bar|big|binom|bot|right|rho|rangle|neq|nu|nabla|notin|newline|natural)(?![a-zA-Z])/g,
    "\\\\$1"
  );
  return repaired;
}

function tryParseJson(candidate: string): unknown {
  try {
    return JSON.parse(candidate);
  } catch {
    return JSON.parse(repairLatexEscapesInJson(candidate));
  }
}

/** Bóc tách chuỗi JSON an toàn kể cả khi model bọc trong ```json ... ``` hoặc quên nhân đôi \ trong LaTeX. */
export function extractJsonPayload(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = (fenced ? fenced[1] : trimmed).trim();

  try {
    return tryParseJson(candidate);
  } catch {
    const startArr = candidate.indexOf("[");
    const endArr = candidate.lastIndexOf("]");
    if (startArr !== -1 && endArr > startArr) {
      return tryParseJson(candidate.slice(startArr, endArr + 1));
    }
    const startObj = candidate.indexOf("{");
    const endObj = candidate.lastIndexOf("}");
    if (startObj !== -1 && endObj > startObj) {
      return tryParseJson(candidate.slice(startObj, endObj + 1));
    }
    throw new Error("AI trả về định dạng JSON không hợp lệ.");
  }
}

function formatGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("API key not valid")) {
    return new Error(
      "GEMINI_API_KEY chưa hợp lệ hoặc đã bị thu hồi. Vui lòng tạo lại API key mới tại Google AI Studio (aistudio.google.com/apikey) rồi cập nhật vào .env.local và Vercel."
    );
  }
  if (
    raw.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.includes("quota")
  ) {
    return new Error(
      "Gemini Free API đang tạm chạm giới hạn tốc độ/lượt gọi trong phút. Vui lòng chờ 30–60 giây rồi bấm lại (không bị trừ lượt AI)."
    );
  }
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED")) {
    return new Error(
      "GEMINI_API_KEY chưa có quyền gọi Generative Language API. Vui lòng tạo key mới trên Google AI Studio."
    );
  }
  return err instanceof Error ? err : new Error("Không gọi được Gemini AI.");
}

async function callGeminiJson(prompt: string): Promise<{
  parsed: unknown;
  tokensUsed: number;
}> {
  const ai = getGeminiClient();
  let lastError: unknown;

  for (const candidate of GEMINI_MODEL_CANDIDATES) {
    try {
      const response = await ai.models.generateContent({
        model: candidate.model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.7,
          thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
        },
      });
      const text = response.text ?? "";
      if (!text.trim()) {
        throw new Error("AI không trả về nội dung.");
      }
      const parsed = extractJsonPayload(text);
      const tokensUsed = Number(
        response.usageMetadata?.totalTokenCount ?? 0
      );
      return {
        parsed,
        tokensUsed: Number.isFinite(tokensUsed) ? tokensUsed : 0,
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Nếu lỗi 404/model không tồn tại, 400 thinking level hoặc quá tải tạm thời thì thử model dự phòng
      if (
        msg.includes("404") ||
        msg.includes("not found") ||
        msg.includes("503") ||
        msg.includes("overloaded") ||
        msg.includes("Thinking level")
      ) {
        continue;
      }
      break;
    }
  }

  throw formatGeminiError(lastError);
}

function coerceAiQuestion(
  raw: unknown,
  fallback: {
    topic: string;
    question_type: QuestionType;
    cognitive_level: CognitiveLevel;
    points: number;
  }
): QuestionDraftInput | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const type = normalizeQuestionType(obj.question_type ?? fallback.question_type);
  const level = normalizeCognitiveLevel(
    obj.cognitive_level ?? fallback.cognitive_level
  );
  const rawPts = Number(obj.points);
  const points =
    Number.isFinite(rawPts) && rawPts > 0 && rawPts <= 10
      ? round2(rawPts)
      : fallback.points;

  const draft: QuestionDraftInput = {
    topic:
      typeof obj.topic === "string" && obj.topic.trim()
        ? obj.topic.trim()
        : fallback.topic,
    question_type: type,
    cognitive_level: level,
    points,
    content: typeof obj.content === "string" ? obj.content.trim() : "",
    answer_data: normalizeAnswerData(type, obj.answer_data),
    explanation:
      typeof obj.explanation === "string" ? obj.explanation.trim() : "",
  };

  return validateQuestionDraft(draft) === null ? draft : null;
}

export async function generateQuestionsWithGemini(params: {
  title: string;
  subject: string;
  grade: string;
  standard: StandardType;
  slots: readonly MatrixQuestionSlot[];
  extraPrompt?: string;
  existingStems?: readonly string[];
}): Promise<{ questions: QuestionDraftInput[]; tokensUsed: number }> {
  const cappedSlots = params.slots.slice(0, 8);
  if (cappedSlots.length === 0) {
    throw new Error("Không có yêu cầu câu hỏi nào để sinh.");
  }

  const levelLabels = getCognitiveLabels(params.standard);
  const standardDesc =
    params.standard === "tt27"
      ? "Thông tư 27/2020/TT-BGDĐT (Tiểu học, thang Mức 1 – Mức 2 – Mức 3)"
      : "Công văn 7991/BGDĐT-GDTrH (THCS/THPT, thang Biết – Hiểu – Vận dụng)";

  const slotLines = cappedSlots
    .map((slot, idx) => {
      const typeName = QUESTION_TYPE_LABELS[slot.question_type].full;
      const lvlName = levelLabels[slot.cognitive_level].full;
      return `${idx + 1}. Chủ đề: "${slot.topic}" | Nội dung trọng tâm: "${slot.contentFocus}"${
        slot.requirement ? ` | Yêu cầu cần đạt: "${slot.requirement}"` : ""
      } | Dạng: ${slot.question_type} (${typeName}) | Mức độ: ${slot.cognitive_level} (${lvlName}) | Điểm: ${slot.points}`;
    })
    .join("\n");

  const avoidList = (params.existingStems ?? [])
    .filter(Boolean)
    .slice(0, 15)
    .map((stem, idx) => `- ${idx + 1}: ${stem.slice(0, 120)}`)
    .join("\n");

  const prompt = `Bạn là chuyên gia ra đề kiểm tra Chương trình GDPT 2018 tại Việt Nam.
Hãy soạn CHÍNH XÁC ${cappedSlots.length} câu hỏi tiếng Việt chuẩn xác về kiến thức, không sai đáp án, phù hợp học sinh ${params.grade || "phổ thông"}, môn ${params.subject || "tổng hợp"}, theo ${standardDesc}.
Tên đề: "${params.title || "Đề kiểm tra định kì"}".
${params.extraPrompt?.trim() ? `Yêu cầu bổ sung của giáo viên: ${params.extraPrompt.trim()}\n` : ""}
Danh sách ${cappedSlots.length} câu cần sinh (giữ đúng thứ tự, đúng question_type, đúng cognitive_level, đúng points):
${slotLines}
${avoidList ? `\nKhông lặp lại nội dung các câu đã có sau:\n${avoidList}\n` : ""}
Quy định định dạng công thức & đáp án:
- Nếu có công thức Toán/Lí/Hóa, bọc trong $...$ (inline) hoặc $$...$$ (hiển thị riêng dòng). Vì trả về JSON, mọi dấu gạch chéo ngược trong LaTeX PHẢI viết nhân đôi (ví dụ \\frac, \\cdot, \\sqrt, \\parallel). KHÔNG viết tiền tố "Câu 1:", "A.", "a)" bên trong nội dung phương án hoặc nhận định.
- Trả về DUY NHẤT một mảng JSON gồm ${cappedSlots.length} phần tử, mỗi phần tử đúng cấu trúc:
{
  "topic": "Tên chủ đề",
  "question_type": "multiple_choice" | "true_false_4" | "short_answer" | "essay",
  "cognitive_level": "nhan_biet" | "thong_hieu" | "van_dung",
  "points": 0.25,
  "content": "Đề bài câu hỏi rõ ràng",
  "answer_data": {
    // Nếu multiple_choice: { "options": ["...", "...", "...", "..."], "correctIndex": 0 } (đúng 4 phương án, 1 đáp án đúng duy nhất)
    // Nếu true_false_4: { "statements": [{"text": "...", "isTrue": true}, {"text": "...", "isTrue": false}, {"text": "...", "isTrue": true}, {"text": "...", "isTrue": false}] } (đúng 4 nhận định)
    // Nếu short_answer: { "answer": "đáp án ngắn gọn", "acceptVariants": ["cách ghi khác nếu có"] }
    // Nếu essay: { "rubric": "Hướng dẫn chấm chi tiết kèm phân bổ điểm từng bước" }
  },
  "explanation": "Lời giải hoặc giải thích ngắn gọn giúp giáo viên kiểm tra nhanh"
}`;

  const { parsed, tokensUsed } = await callGeminiJson(prompt);
  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { questions?: unknown[] })?.questions)
      ? (parsed as { questions: unknown[] }).questions
      : [];

  const questions: QuestionDraftInput[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const slot = cappedSlots[Math.min(i, cappedSlots.length - 1)];
    const valid = coerceAiQuestion(rawList[i], {
      topic: slot.topic,
      question_type: slot.question_type,
      cognitive_level: slot.cognitive_level,
      points: slot.points,
    });
    if (valid) questions.push(valid);
  }

  if (questions.length === 0) {
    throw new Error(
      "AI chưa sinh được câu hỏi hợp lệ theo định dạng chuẩn. Vui lòng thử lại."
    );
  }

  return { questions, tokensUsed };
}

export async function generateQuestionVariantWithGemini(params: {
  subject: string;
  grade: string;
  standard: StandardType;
  original: QuestionDraftInput;
}): Promise<{ question: QuestionDraftInput; tokensUsed: number }> {
  const { original } = params;
  // Lọc bỏ chuỗi ảnh base64 trước khi đưa câu hỏi gốc vào prompt để tránh tốn token
  const {
    imageUrl: _ignoredImageUrl,
    imageCaption: _ignoredImageCaption,
    ...cleanAnswerData
  } = original.answer_data as unknown as Record<string, unknown>;
  void _ignoredImageUrl;
  void _ignoredImageCaption;
  const promptOriginal = {
    ...original,
    answer_data: cleanAnswerData,
  };
  const prompt = `Bạn là giáo viên giỏi Chương trình GDPT 2018 tại Việt Nam.
Hãy tạo 1 CÂU HỎI TƯƠNG TỰ (đổi số liệu, biểu thức hoặc tình huống thực tế khác hẳn, KHÔNG trùng đề cũ) nhưng giữ nguyên dạng bài, kỹ năng đánh giá, dạng câu hỏi (${original.question_type}), mức độ (${original.cognitive_level}), chủ đề ("${original.topic}") và điểm (${original.points}) cho môn ${params.subject || "phổ thông"}, ${params.grade || "phổ thông"}.

Câu hỏi gốc cần đổi số/ngữ cảnh:
${JSON.stringify(promptOriginal, null, 2)}

Quy định:
- Nếu có công thức Toán/Lí/Hóa, bọc trong $...$. KHÔNG viết tiền tố "A.", "B.", "a)" vào từng phương án/nhận định.
- Tính toán đáp án mới thật chính xác và cập nhật lời giải mới tương ứng.
- Trả về DUY NHẤT 1 đối tượng JSON có các khóa: topic, question_type, cognitive_level, points, content, answer_data, explanation.`;

  const { parsed, tokensUsed } = await callGeminiJson(prompt);
  const candidate = Array.isArray(parsed) ? parsed[0] : parsed;
  const valid = coerceAiQuestion(candidate, {
    topic: original.topic,
    question_type: original.question_type,
    cognitive_level: original.cognitive_level,
    points: original.points,
  });

  if (!valid) {
    throw new Error(
      "AI chưa tạo được phiên bản đổi số hợp lệ. Vui lòng thử bấm lại."
    );
  }

  return { question: valid, tokensUsed };
}

export interface GenerateStudentCommentParams {
  studentName: string;
  className: string;
  grade: string;
  teacherName: string;
  totalStars: number;
  positiveCount: number;
  negativeCount: number;
  positiveReasons: readonly string[];
  negativeReasons: readonly string[];
  examCount: number;
  averageScore: number | null;
  recentExamLines: readonly string[];
  tone: "than_thien" | "khich_le" | "trang_trong";
  extraNote?: string;
}

/**
 * Gọi Gemini tạo lời nhận xét học sinh cá nhân hóa, chân thành và chuẩn mực sư phạm để gửi Zalo Phụ huynh.
 */
export async function generateStudentCommentWithGemini(
  params: GenerateStudentCommentParams
): Promise<{ comment: string; tokensUsed: number }> {
  const ai = getGeminiClient();

  const toneGuide =
    params.tone === "trang_trong"
      ? "Giọng văn trang trọng, chuẩn mực sư phạm, rõ ràng."
      : params.tone === "khich_le"
        ? "Giọng văn ấm áp, khích lệ tinh thần, nhấn mạnh điểm mạnh trước rồi góp ý nhẹ nhàng."
        : "Giọng văn thân thiện, gần gũi như giáo viên chủ nhiệm/bộ môn nhắn tin Zalo cho phụ huynh.";

  const examSummary =
    params.examCount > 0 && params.averageScore !== null
      ? `Đã làm ${params.examCount} bài kiểm tra, điểm trung bình ${params.averageScore.toFixed(2)}/10. Chi tiết gần nhất: ${params.recentExamLines.slice(0, 4).join("; ") || "không có"}.`
      : "Chưa có dữ liệu điểm bài kiểm tra Online gần đây.";

  const behaviorSummary = `Tổng sao thi đua hiện tại: ${params.totalStars} sao (${params.positiveCount} lượt khen thưởng, ${params.negativeCount} lượt nhắc nhở). Khen thưởng gần đây: ${params.positiveReasons.join(", ") || "chưa ghi nhận"}. Cần khắc phục: ${params.negativeReasons.join(", ") || "không có"}.`;

  const prompt = [
    "Bạn là giáo viên Việt Nam giàu kinh nghiệm. Hãy viết ĐÚNG 1 đoạn nhận xét cá nhân hóa ngắn gọn (3 đến 5 câu, khoảng 65-115 từ) để gửi qua Zalo cho phụ huynh của học sinh dưới đây.",
    toneGuide,
    "QUY TẮC BẮT BUỘC:",
    "- Viết bằng tiếng Việt tự nhiên, chân thành, không dùng ký hiệu Markdown (không dùng **, #, gạch đầu dòng).",
    "- Nêu cụ thể dữ liệu điểm số / thi đua thực tế nếu có, KHÔNG bịa đặt thành tích không có trong dữ liệu.",
    "- Có 1 lời khuyên ngắn gọn, thiết thực để phụ huynh phối hợp cùng con ở nhà.",
    "- Chỉ trả về trực tiếp đoạn văn nhận xét, không thêm tiêu đề hay giải thích thừa.",
    "",
    `Học sinh: ${params.studentName}`,
    `Lớp: ${params.className}${params.grade ? ` (${params.grade})` : ""}`,
    params.teacherName ? `Giáo viên: ${params.teacherName}` : "",
    `Thi đua: ${behaviorSummary}`,
    `Học tập: ${examSummary}`,
    params.extraNote?.trim()
      ? `Ghi chú riêng của giáo viên: ${params.extraNote.trim()}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  let lastErr: unknown = null;
  for (const candidate of GEMINI_MODEL_CANDIDATES) {
    try {
      const response = await ai.models.generateContent({
        model: candidate.model,
        contents: prompt,
        config: {
          temperature: 0.7,
          thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
        },
      });

      const text = (response.text ?? "").trim().replace(/^["']|["']$/g, "");
      if (!text || text.length < 20) {
        throw new Error("AI trả về nội dung nhận xét quá ngắn.");
      }

      const tokensUsed = Number(response.usageMetadata?.totalTokenCount ?? 0);
      return {
        comment: text.slice(0, 1400),
        tokensUsed: Number.isFinite(tokensUsed) ? tokensUsed : 0,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  throw formatGeminiError(lastErr);
}

