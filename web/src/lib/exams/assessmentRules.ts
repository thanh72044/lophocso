import type { AssessmentPeriod, StandardType } from "./matrix";

// Đối chiếu ngày 08/12/2026. Không coi phần tóm tắt là văn bản pháp quy.
export const ASSESSMENT_SOURCES = [
  {
    label: "TT27/2020 — Điều 7 (bản chụp)",
    url: "https://edu.viettel.vn/upload/103416/20201022/thong-tu-27-2020-tt-bgddt-quy-dinh-danh-gia-hoc-sinh-tieu-hoc_719d9d88c3.pdf",
  },
  {
    label: "CV7991/2024 và phụ lục (bản đăng tại trường)",
    url: "http://c3nguyentatthanh.daknong.edu.vn/wp-content/uploads/Cong-van-7991-BGDĐT-GDTrH-huong-dan-kiem-tra-danh-gia.pdf",
  },
  {
    label: "TT89/2026 sửa đổi TT27 và TT22 — bản ký của Bộ",
    url: "https://moet.gov.vn/upload/2007219/20261020/89_2026_TT_BGDDT.signed_4ef7d.pdf",
  },
] as const;

export function getGradeNumber(grade: string): number {
  return Number(/^Lớp (\d{1,2})$/.exec(grade.trim())?.[1] ?? 0);
}

export function getStandardForGrade(grade: string): StandardType {
  const n = getGradeNumber(grade);
  return n >= 1 && n <= 5 ? "tt27" : "cv7991";
}

export function getPrimaryPeriodicSubjects(grade: string): string[] {
  const n = getGradeNumber(grade);
  if (n < 1 || n > 5) return [];
  return [
    "Toán", "Tiếng Việt (Tiểu học)",
    ...(n >= 3 ? ["Tiếng Anh", "Ngoại ngữ 1", "Tin học", "Công nghệ", "Tin học và Công nghệ (Tiểu học)"] : []),
    ...(n >= 4 ? ["Khoa học (Tiểu học)", "Lịch sử và Địa lí"] : []),
  ];
}

export function getPrimaryPeriodIssue(grade: string, subject: string, period: AssessmentPeriod): { field: "subject" | "period"; message: string } | null {
  const n = getGradeNumber(grade);
  if (n < 1 || n > 5 || !subject || !period || period === "other") return null;
  if (!getPrimaryPeriodicSubjects(grade).includes(subject)) {
    return { field: "subject", message: "Môn này không thuộc phạm vi bài kiểm tra định kỳ có điểm số ở khối đã chọn theo Điều 7 TT27. Có thể dùng bản nháp để ôn tập; không đồng nhất đánh giá định kỳ bằng nhận xét với bài kiểm tra có điểm." };
  }
  if ((period === "midterm_1" || period === "midterm_2") && (n < 4 || !["Toán", "Tiếng Việt (Tiểu học)"].includes(subject))) {
    return { field: "period", message: "Theo Điều 7 TT27, bài kiểm tra giữa học kỳ I/II có thêm ở lớp 4, lớp 5 cho môn Toán và Tiếng Việt. Các môn/khối còn lại trong phạm vi có bài kiểm tra định kỳ thực hiện cuối học kỳ I và cuối năm học." };
  }
  return null;
}

export function getAssessmentNotes(standard: StandardType, grade: string, period: AssessmentPeriod): string[] {
  const notes = standard === "tt27" ? [
    "TT27, Điều 7: ba mức Mức 1–2–3 có mô tả riêng; không quy định một tỷ lệ điểm chung cho mọi môn/lớp. Điểm bài kiểm tra theo thang 10, không có điểm thập phân; không tự suy ra cách làm tròn.",
    "Cuối học kỳ I và cuối năm: bài kiểm tra ở các môn bắt buộc Tiếng Việt, Toán, Ngoại ngữ 1, Lịch sử và Địa lí, Khoa học, Tin học và Công nghệ khi có trong chương trình khối đó. Giữa kỳ I/II: thêm Toán, Tiếng Việt ở lớp 4–5.",
  ] : [
    "TT22, Điều 7: bài kiểm tra có điểm số dựa trên ma trận, bản đặc tả, yêu cầu cần đạt của chương trình. Môn đánh giá bằng nhận xét, bài thực hành và dự án cần hướng dẫn, tiêu chí đánh giá phù hợp; không ép thành đề 10 điểm.",
    "Thời gian theo TT22: môn có tối đa 70 tiết/năm là 45 phút; trên 70 tiết/năm là 60–90 phút; môn chuyên tối đa 120 phút. Giáo viên đối chiếu kế hoạch giáo dục; giới hạn nhập liệu không thay quy định này.",
    "CV7991: đoạn hướng dẫn xây dựng ma trận, đặc tả, đề và hướng dẫn chấm theo phụ lục nêu cấp THPT. Phụ lục tham khảo có 3–2–2–3 điểm, mức độ 40–30–30; môn không dùng trả lời ngắn chuyển điểm phần đó sang Đúng/Sai. THCS đối chiếu hướng dẫn của Sở/đơn vị, không tự áp cứng mẫu THPT.",
  ];
  const n = getGradeNumber(grade);
  if ([5, 9, 12].includes(n) && ["endterm_1", "endterm_2"].includes(period)) {
    notes.push("TT89/2026 (hiệu lực 01/12/2026): Sở GDĐT lựa chọn, thông báo một số môn kiểm tra cuối kỳ theo đề chung cho lớp 5, 9, 12. Kiểm tra thông báo địa phương trước khi dùng đề tự soạn; bản mẫu không thay đề chung.");
  }
  notes.push("TT89/2026 bổ sung yêu cầu về kiểm tra trên máy tính ở Trung học và điều chỉnh đánh giá học sinh khuyết tật theo kế hoạch giáo dục cá nhân. Công cụ này mới lập hồ sơ ma trận, không thay toàn bộ quy trình đánh giá hay phê duyệt của đơn vị.");
  return notes;
}