import { MAX_QUESTION_IMAGE_DATA_URL_LENGTH } from "./questions";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const MAX_RAW_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_IMAGE_WIDTH = 960;
const MAX_IMAGE_HEIGHT = 720;
const KEEP_ORIGINAL_MAX_LENGTH = 220_000;

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Không đọc được dữ liệu hình ảnh."));
      }
    };
    reader.onerror = () => reject(new Error("Không đọc được tệp hình ảnh."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error("Không mở được hình ảnh này. Vui lòng chọn ảnh PNG/JPG/WebP.")
      );
    img.src = src;
  });
}

/**
 * Xử lý tệp ảnh upload hoặc dán từ clipboard (Ctrl + V):
 * - Kiểm tra định dạng an toàn (PNG, JPG, WebP, GIF) & dung lượng đầu vào <= 5MB.
 * - Tự động thu gọn kích thước tối đa 960x720 và nén nhẹ để lưu nhanh và sẵn sàng xuất Word.
 */
export async function processQuestionImageFile(file: File): Promise<string> {
  const mime = (file.type || "").toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    throw new Error(
      "Chỉ hỗ trợ hình ảnh định dạng PNG, JPG, WebP hoặc GIF."
    );
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error(
      "Ảnh gốc vượt quá 5 MB. Vui lòng chọn ảnh nhẹ hơn hoặc chụp lại vùng cần dùng."
    );
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  // Giữ nguyên GIF nhẹ (tránh làm mất khung hình nếu là GIF nhỏ)
  if (mime === "image/gif") {
    if (rawDataUrl.length <= MAX_QUESTION_IMAGE_DATA_URL_LENGTH) {
      return rawDataUrl;
    }
    throw new Error("Ảnh GIF quá nặng. Vui lòng đổi sang ảnh PNG hoặc JPG.");
  }

  const img = await loadImageElement(rawDataUrl);
  const scale = Math.min(
    1,
    MAX_IMAGE_WIDTH / Math.max(1, img.naturalWidth),
    MAX_IMAGE_HEIGHT / Math.max(1, img.naturalHeight)
  );

  // Nếu ảnh gốc đã nhỏ gọn và vừa khung, giữ nguyên để hình vẽ Toán/Lí sắc nét nhất
  if (scale === 1 && rawDataUrl.length <= KEEP_ORIGINAL_MAX_LENGTH) {
    return rawDataUrl;
  }

  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    if (rawDataUrl.length <= MAX_QUESTION_IMAGE_DATA_URL_LENGTH) {
      return rawDataUrl;
    }
    throw new Error("Trình duyệt không hỗ trợ nén ảnh. Vui lòng chọn ảnh nhỏ hơn.");
  }

  // Nền trắng để ảnh PNG trong suốt (hình vẽ hình học) hiển thị rõ cả trên web và file Word
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // Ưu tiên PNG nếu sau khi thu gọn vẫn nhẹ (rất nét cho hình vẽ đồ thị/hình học)
  if (mime === "image/png") {
    const pngDataUrl = canvas.toDataURL("image/png");
    if (pngDataUrl.length <= 280_000) {
      return pngDataUrl;
    }
  }

  const candidates = [
    canvas.toDataURL("image/webp", 0.84),
    canvas.toDataURL("image/jpeg", 0.82),
    canvas.toDataURL("image/jpeg", 0.68),
  ];

  for (const dataUrl of candidates) {
    if (
      dataUrl.startsWith("data:image/") &&
      dataUrl.length <= MAX_QUESTION_IMAGE_DATA_URL_LENGTH
    ) {
      return dataUrl;
    }
  }

  throw new Error(
    "Hình ảnh vẫn còn quá nặng sau khi nén. Vui lòng cắt gọn vùng ảnh cần minh họa."
  );
}

/** Rút tệp ảnh đầu tiên từ sự kiện Clipboard (Ctrl + V). */
export function extractImageFileFromClipboard(
  clipboardData: DataTransfer | null
): File | null {
  if (!clipboardData) return null;

  if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) return file;
      }
    }
  }

  if (clipboardData.files) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const file = clipboardData.files[i];
      if (file.type.startsWith("image/")) {
        return file;
      }
    }
  }

  return null;
}

