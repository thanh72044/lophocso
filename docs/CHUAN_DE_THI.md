# Đặc tả Kỹ thuật Đề Thi Chuẩn Mới (CV 7991 & TT 27)

Tài liệu này dùng làm chuẩn kỹ thuật chung cho module **Ma trận đề – Sinh câu hỏi AI – Trộn đề – Xuất Word – Chấm bài Online**.

---

## 1. Cấu trúc Đề thi chuẩn Công văn 7991 (THCS / THPT — Thang 10,0 điểm)

Đề thi chuẩn gồm **2 Phần lớn**, chia thành **4 dạng thức câu hỏi** (`question_type` trong DB):

| Phần | Dạng thức (`question_type`) | Tỷ lệ gợi ý | Quy tắc chấm & trộn |
|---|---|---|---|
| **Phần I.1** | `multiple_choice` (Nhiều lựa chọn A, B, C, D) | ~3,0 điểm (thường 12 câu × 0,25đ) | Trộn thứ tự câu + trộn thứ tự 4 đáp án A, B, C, D. |
| **Phần I.2** | `true_false_4` (Đúng / Sai — mỗi câu gồm 4 ý a, b, c, d) | ~2,0 điểm (thường 2 câu × 1,0đ) | Trộn thứ tự câu + tùy chọn đảo thứ tự 4 ý a, b, c, d. **Tính điểm lũy tiến:** đúng 1 ý = `0,1đ`; 2 ý = `0,25đ`; 3 ý = `0,5đ`; 4 ý = `1,0đ`; 0 ý = `0đ`. |
| **Phần I.3** | `short_answer` (Trả lời ngắn) | ~2,0 điểm (thường 4 câu × 0,5đ) | Học sinh tự điền đáp án ngắn/con số. Trộn thứ tự câu. Khi chấm online nên `.trim().toLowerCase()` và chuẩn hóa dấu `.` / `,` thập phân. |
| **Phần II** | `essay` (Tự luận) | ~3,0 điểm | Trộn thứ tự câu (nếu có nhiều câu) hoặc giữ nguyên. Chấm theo rubric hướng dẫn. |

*Lưu ý Tiểu học (Thông tư 27):* Thang điểm 10, đánh giá theo 3 mức (*Mức 1: Nhận biết, Mức 2: Kết nối/Thông hiểu, Mức 3: Vận dụng*), chủ yếu kết hợp `multiple_choice`, điền khuyết (`short_answer`) và `essay`.

---

## 2. Schema JSON cho `answer_data` (Bảng `exam_questions`)

```ts
// 1. multiple_choice
export interface MultipleChoiceAnswer {
  options: [string, string, string, string]; // 4 phương án
  correctIndex: 0 | 1 | 2 | 3;               // Chỉ số đáp án đúng (0=A, 1=B, 2=C, 3=D)
}

// 2. true_false_4
export interface TrueFalse4Answer {
  statements: [
    { text: string; isTrue: boolean },
    { text: string; isTrue: boolean },
    { text: string; isTrue: boolean },
    { text: string; isTrue: boolean }
  ];
}

// 3. short_answer
export interface ShortAnswerData {
  answer: string;            // Đáp án chuẩn, VD: "12.5" hoặc "12,5"
  acceptVariants?: string[]; // Các biến thể chấp nhận khi chấm tự động
}

// 4. essay
export interface EssayAnswer {
  rubric: string;            // Hướng dẫn chấm & biểu điểm chi tiết
}
```

---

## 3. Quy tắc Chấm Điểm Lũy Tiến cho `true_false_4` (Code thuần)

```ts
export function scoreTrueFalse4(
  studentChoices: boolean[],
  correctFlags: boolean[],
  maxPoints = 1.0
): number {
  let correctCount = 0;
  for (let i = 0; i < 4; i++) {
    if (studentChoices[i] === correctFlags[i]) correctCount++;
  }
  const ratioMap: Record<number, number> = {
    0: 0,
    1: 0.1,
    2: 0.25,
    3: 0.5,
    4: 1.0,
  };
  return Number(((ratioMap[correctCount] ?? 0) * maxPoints).toFixed(2));
}
```

---

## 4. Quy chuẩn Xuất File Word (`.docx`) cho Trường học VN
Khi dùng thư viện `docx` tạo đề thi / ma trận / bảng đáp án:
- **Khổ giấy:** A4, lề chuẩn (Trên/Dưới 2cm, Trái 2.5–3cm, Phải 1.5–2cm).
- **Font chữ:** `Times New Roman` toàn bộ tài liệu; cỡ chữ `13pt` (hoặc `12pt` cho bảng ma trận nhiều cột).
- **Phần Header đề thi (Bảng 2 cột không viền):**
  - Cột trái: `SỞ GD&ĐT ... / TRƯỜNG ...` (in hoa) + `ĐỀ KIỂM TRA ...`
  - Cột phải: `Môn: ... — Lớp: ...` + `Thời gian làm bài: ... phút` + `Mã đề: 101` (đóng khung nổi bật).
- **Phần Footer:**
  - Nếu user thuộc gói `free`: thêm dòng nhỏ `"Tạo bởi LopHocSo.vn (Bản dùng thử)"`.
  - Nếu user thuộc gói `pro`: không watermark, chỉ hiển thị số trang `Trang X / Y`.
- **Xuất kèm Bảng Đáp án Tổng hợp:** Xuất riêng 1 file hoặc trang cuối gồm bảng kẻ sẵn cột `Câu | Mã 101 | Mã 102 | Mã 103 | Mã 104` cho cả Trắc nghiệm A/B/C/D, Đúng/Sai (dạng `Đ-S-Đ-S`), và Trả lời ngắn.

