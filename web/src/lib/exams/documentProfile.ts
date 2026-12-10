import type { StandardType } from "./matrix";

/** Chỉ là cách trình bày; không quyết định điểm, mức độ hay điều kiện duyệt hồ sơ. */
export interface DocumentProfile {
  version: 1;
  name: string;
  orientation: "portrait" | "landscape";
  labels: {
    documentTitle: string;
    matrixTitle: string;
    specificationTitle: string;
    topic: string;
    content: string;
    requirement: string;
    allocation: string;
  };
  sections: {
    specification: boolean;
    questionDetails: boolean;
    guidance: boolean;
    signatures: boolean;
    competency: boolean;
  };
  signatureLabels: [string, string, string];
}

export function createDocumentProfile(standard: StandardType): DocumentProfile {
  if (standard === "tt27") {
    return {
      version: 1,
      name: "Khung Tiểu học — tham khảo TT27",
      orientation: "portrait",
      labels: {
        documentTitle: "MA TRẬN VÀ BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ",
        matrixTitle: "I. KHUNG MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ",
        specificationTitle: "II. BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ",
        topic: "Mạch kiến thức / Chủ đề",
        content: "Nội dung / Đơn vị kiến thức",
        requirement: "Yêu cầu cần đạt",
        allocation: "Số câu hỏi ở các mức độ đánh giá",
      },
      sections: { specification: true, questionDetails: false, guidance: true, signatures: true, competency: true },
      signatureLabels: ["DUYỆT CỦA BAN GIÁM HIỆU", "TỔ TRƯỞNG CHUYÊN MÔN", "NGƯỜI RA ĐỀ"],
    };
  }
  return {
    version: 1,
    name: "Khung tham khảo phụ lục CV7991",
    orientation: "landscape",
    labels: {
      documentTitle: "MA TRẬN VÀ BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ",
      matrixTitle: "I. KHUNG MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ",
      specificationTitle: "II. BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ",
      topic: "Chủ đề/Chương",
      content: "Nội dung/đơn vị kiến thức",
      requirement: "Yêu cầu cần đạt",
      allocation: "Số câu hỏi ở các mức độ đánh giá",
    },
    sections: { specification: true, questionDetails: false, guidance: true, signatures: true, competency: true },
    signatureLabels: ["DUYỆT CỦA BAN GIÁM HIỆU", "TỔ TRƯỞNG CHUYÊN MÔN", "NGƯỜI RA ĐỀ"],
  };
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** Chỉ nhận các trường hỗ trợ, không render HTML hoặc dùng dữ liệu lạ làm CSS. */
export function normalizeDocumentProfile(raw: unknown, standard: StandardType): DocumentProfile {
  const defaults = createDocumentProfile(standard);
  const input = object(raw);
  const labels = object(input.labels);
  const sections = object(input.sections);
  const text = (value: unknown, fallback: string) => typeof value === "string" && value.trim() ? value.trim().slice(0, 200) : fallback;
  return {
    ...defaults,
    name: text(input.name, defaults.name),
    orientation: input.orientation === "landscape" || input.orientation === "portrait" ? input.orientation : defaults.orientation,
    labels: Object.fromEntries(Object.entries(defaults.labels).map(([key, value]) => [key, text(labels[key], value)])) as DocumentProfile["labels"],
    sections: Object.fromEntries(Object.entries(defaults.sections).map(([key, value]) => [key, typeof sections[key] === "boolean" ? sections[key] : value])) as DocumentProfile["sections"],
    signatureLabels: defaults.signatureLabels.map((value, index) => text(Array.isArray(input.signatureLabels) ? input.signatureLabels[index] : null, value)) as DocumentProfile["signatureLabels"],
  };
}

interface ProfileStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function storageKey(userId: string, standard: StandardType) {
  return `lophocso:document-profile:v1:${userId}:${standard}`;
}

export function loadDefaultDocumentProfile(storage: ProfileStorage, userId: string, standard: StandardType): DocumentProfile | null {
  try {
    const saved = storage.getItem(storageKey(userId, standard));
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    return object(parsed).version === 1 ? normalizeDocumentProfile(parsed, standard) : null;
  } catch { return null; }
}

export function saveDefaultDocumentProfile(storage: ProfileStorage, userId: string, standard: StandardType, profile: DocumentProfile): void {
  // Chỉ lưu thiết lập biểu mẫu, không đưa nội dung đề/giáo viên vào bộ nhớ trình duyệt.
  storage.setItem(storageKey(userId, standard), JSON.stringify(normalizeDocumentProfile(profile, standard)));
}