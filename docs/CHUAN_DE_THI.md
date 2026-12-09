# Đặc tả Kỹ thuật Ma trận, Đề kiểm tra (CV 7991 & TT27)

Tài liệu này dùng làm chuẩn kỹ thuật chung cho module **Ma trận đề – Sinh câu hỏi AI – Trộn đề – Xuất Word – Chấm bài Online**.

---

## 1. Phạm vi, căn cứ và mẫu tham khảo

- **Tiểu học:** Thông tư 27/2020/TT-BGDĐT về đánh giá học sinh tiểu học; mức độ câu hỏi và điểm bài kiểm tra định kỳ cần đối chiếu Điều 7.
- **THCS/THPT:** Thông tư 22/2021/TT-BGDĐT về đánh giá học sinh và Công văn 7991/BGDĐT-GDTrH ngày 17/12/2024 về kiểm tra, đánh giá. Khi áp dụng phải đọc đúng phạm vi nội dung/phụ lục và hướng dẫn hiện hành của địa phương, đơn vị.
- **Không coi tài liệu kỹ thuật này là văn bản pháp quy.** Đã đối chiếu CV7991/phụ lục, Điều 7 TT27/TT22 và bản ký TT89/2026 trong phạm vi module ngày 08/12/2026; xem [nguồn, phạm vi và giới hạn](DOI_CHIEU_VAN_BAN.md). Không lưu PDF gốc trong repo; không tuyên bố mọi đề của mọi môn, mọi cấp phải theo một cấu trúc duy nhất hoặc đều phải có đủ 4 dạng câu hỏi.
- Font, bố cục Word, mẫu phân bổ điểm và phép phân bổ ma trận trong phần mềm là lựa chọn kỹ thuật sản phẩm, trừ khi có căn cứ áp dụng cụ thể.
- Giáo viên chọn môn, khối, thời điểm kiểm tra, ghi căn cứ và rà soát chuyên môn. Các trường này là điều kiện kiểm tra cấu hình của sản phẩm, không phải khẳng định về một biểu mẫu bắt buộc trong văn bản.

### 1.1. Bốn dạng câu hỏi phần mềm hỗ trợ

| Phần | Dạng thức (`question_type`) | Tỷ lệ gợi ý | Quy tắc chấm & trộn |
|---|---|---|---|
| **Phần I.1** | `multiple_choice` (Nhiều lựa chọn A, B, C, D) | ~3,0 điểm (thường 12 câu × 0,25đ) | Trộn thứ tự câu + trộn thứ tự 4 đáp án A, B, C, D. |
| **Phần I.2** | `true_false_4` (Đúng / Sai — mỗi câu gồm 4 nhận định a, b, c, d) | Ví dụ 2,0 điểm (2 câu × 1,0đ) | Mỗi nhận định có mức độ riêng. Giáo viên chọn cộng điểm từng nhận định được đánh giá đúng theo đáp án hoặc lũy tiến khi có hướng dẫn phù hợp; mặc định **chưa xác nhận cách chấm**. Chỉ đảo nhận định nếu độc lập và cập nhật đồng thời đáp án/mức độ/liên kết yêu cầu cần đạt. |
| **Phần I.3** | `short_answer` (Trả lời ngắn) | ~2,0 điểm (thường 4 câu × 0,5đ) | Học sinh tự điền đáp án ngắn/con số. Trộn thứ tự câu. Khi chấm online nên `.trim().toLowerCase()` và chuẩn hóa dấu `.` / `,` thập phân. |
| **Phần II** | `essay` (Tự luận) | ~3,0 điểm | Trộn thứ tự câu (nếu có nhiều câu) hoặc giữ nguyên. Chấm theo rubric hướng dẫn. |

**Phân bổ 3–2–2–3 và mức độ 40–30–30 có trong phụ lục tham khảo CV7991; sản phẩm dùng làm cấu trúc khởi đầu, không áp bắt buộc cho mọi môn/lớp.** Chú thích phụ lục nêu khoảng điểm/tỷ lệ, và môn không dùng trả lời ngắn chuyển toàn bộ điểm phần này sang Đúng/Sai. Đoạn hướng dẫn xây dựng hồ sơ theo phụ lục nêu cấp THPT; THCS phải đối chiếu hướng dẫn hiện hành tại đơn vị. Nhãn Phần I.1/I.2/I.3/II là cách đặt tên của sản phẩm.

### 1.2. Mức độ và mẫu theo cấp học

- THCS/THPT dùng nhãn **Biết – Hiểu – Vận dụng**. Mẫu mới của sản phẩm có 12 câu nhiều lựa chọn, 2 câu Đúng/Sai, 4 câu trả lời ngắn, 3 câu tự luận, đủ 10 điểm; tỷ lệ điểm **40–30–30** là mục tiêu của riêng mẫu này, không tự ép lên đề cũ hay mọi bài kiểm tra.
- Tiểu học dùng đúng ba nhãn **Mức 1 – Mức 2 – Mức 3**, không đồng nhất máy móc với ba nhãn THCS/THPT:
  1. Nhận biết, nhắc lại, mô tả nội dung đã học; áp dụng trực tiếp trong tình huống quen thuộc.
  2. Kết nối, sắp xếp nội dung đã học để giải quyết vấn đề có nội dung tương tự.
  3. Vận dụng để giải quyết vấn đề mới hoặc đưa ra phản hồi hợp lý trong học tập, cuộc sống.
- TT27: bài kiểm tra chấm theo thang 10, không dùng điểm thập phân; **điểm thành phần có thể lẻ**. Không tự suy ra quy tắc làm tròn điểm bài. Phần chấm online phải chốt hướng dẫn trước khi thực hiện.
- Mẫu Tiểu học không có tỷ lệ mục tiêu mặc định, không tự bật Đúng/Sai. Giáo viên cấu hình theo môn, lớp và thời điểm. Chưa có thư viện mẫu chuyên môn đã kiểm chứng theo từng môn/lớp.

### 1.3. Dữ liệu Ma trận / Bản đặc tả phiên bản 2

Lưu trong `exams.matrix_json`, không cần thay bảng database:
- `schemaVersion: 2`; `standard`, `enabledTypes`, `pointsPerQuestion` (điểm câu nhiều lựa chọn/trả lời ngắn; điểm gợi ý khi thêm câu tự luận/Đúng-Sai).
- `assessmentPeriod`: `"" | midterm_1 | endterm_1 | midterm_2 | endterm_2 | other`; chuỗi rỗng là chưa chọn, tách biệt với `other` (Khác / Ôn tập). Dữ liệu cũ có lựa chọn vẫn giữ nguyên.
- `guidanceReference`: căn cứ/hướng dẫn giáo viên đang áp dụng.
- `trueFalseScoring`: `unconfirmed | per_statement | progressive`.
- `targetLevelPercents`: `null` nếu không kiểm tra tỷ lệ; nếu cấu hình thì tổng ba mức bằng 100 và phải khớp số điểm đã phân bổ.
- `reviewStatus`: `draft | reviewed` — chỉ là trạng thái kiểm tra cấu hình, **không phải chứng nhận đúng chuẩn**; khi tải lại yêu cầu rà soát, khi sửa dữ liệu trở về nháp.
- `documentProfile?` (version 1): thiết lập trình bày độc lập gồm tên mẫu, hướng A4 dọc/ngang, nhãn tiêu đề/cột, các phần in và ba chức danh ký. Chỉnh biểu mẫu không đổi nội dung, số câu/điểm hay xác nhận chuyên môn; ẩn phần in không xóa dữ liệu hoặc làm validation bỏ qua mục còn thiếu. JSON cũ không có trường này dùng bố cục mặc định, không tự thay phân bổ.
- Mỗi dòng `topics` là **một đơn vị nội dung**: `id`, `topic` (chủ đề), `content` (đơn vị kiến thức), `requirements` theo ba mức, `counts` cho số câu, `questionPlans` cho câu tự luận/Đúng-Sai. Có thể lặp tên chủ đề trên nhiều dòng.
- Một câu/nhận định/phần trả lời liên kết yêu cầu cần đạt bằng **id dòng nội dung + mức độ**. Nội dung cụ thể và yêu cầu từng mức do giáo viên nhập; không sao chép mô tả chung vào mọi mức.
- `questionPlans.true_false_4 | essay`: danh sách câu có `id`, `level`, `points`, `parts`; mỗi phần tử `parts` (nhận định Đúng/Sai hoặc phần trả lời tự luận) có `id`, `label`, `level`, `points`. Tổng điểm thành phần phải bằng điểm câu khi chấm cộng điểm từng nhận định/tự luận. Câu tự luận có thể không chia phần nhỏ.
- `counts` của tự luận/Đúng-Sai được đồng bộ theo câu để tương thích dữ liệu cũ; **thống kê mức độ dùng `parts`**, không dùng mức chung của câu khi đã chia phần nhỏ.
- **Số câu độc lập khác số đơn vị đánh giá** (cách gọi trên giao diện, trước đây là lệnh hỏi/ý). Đơn vị đánh giá là câu không chia nhỏ, nhận định Đúng/Sai hoặc phần trả lời tự luận. Ví dụ 2 câu Đúng/Sai gồm 8 nhận định, không được cộng thành 8 câu. Bảng ma trận hiển thị số nhận định/phần trả lời theo mức và tổng câu riêng.
- Nếu chấm Đúng/Sai lũy tiến, chia đều điểm tối đa của câu cho 4 nhận định **chỉ là quy ước thống kê ma trận**, không phải điểm chấm độc lập. Cảnh báo này luôn xuất kèm Word; giáo viên đối chiếu cách lập ma trận tại đơn vị.
- Đọc JSON cũ phải giữ nguyên điểm/số câu/mô tả, không ép mẫu 40–30–30 lên đề cũ. `requirement` cũ giữ để tham khảo; thiếu `content`/yêu cầu theo mức/cách chấm sẽ được báo, không tự điền.

### 1.4. Lưu nháp và xuất Word

- Luôn cho lưu nháp (cần tên) và xuất Word nháp dù chưa đủ 10 điểm/thiếu thông tin; file ghi rõ **BẢN NHÁP** và danh sách cần bổ sung, kể cả tài khoản Pro.
- Lưu/xuất **đã kiểm tra cấu hình** cần: đủ 10 điểm; môn, khối hợp chế độ; thời điểm, căn cứ; thời lượng nguyên trong giới hạn kỹ thuật 5–180 phút; tên chủ đề, đơn vị nội dung; yêu cầu cần đạt tại mọi mức có câu/ý; biểu điểm hợp lệ; đúng 4 ý cho Đúng/Sai; chính sách chấm đã xác nhận; tỷ lệ mục tiêu khớp nếu có.
- Giới hạn thời lượng trên không thay quy định thời gian theo môn. Chưa kiểm tra nội dung câu hỏi, đáp án, sự phù hợp chuyên môn hay toàn bộ quy định pháp lý ở Bước 1.3.
- Word mặc định xuất cả đặc tả theo mức và phân bổ điểm câu/ý dự kiến; có thể ẩn phần trình bày trong “Sửa biểu mẫu”, không tự suy ra hồ sơ đủ điều kiện. Dữ liệu thiếu vẫn có trong báo cáo của bản nháp. Tài liệu là bảng/đoạn Word sửa được, không phải ảnh. Hướng dẫn chấm/rubric nội dung và đối soát với câu hỏi thực tế sẽ làm ở Bước 1.4–1.5.
- Giao diện nhập liệu không hiện câu cảnh báo đỏ, nền/viền đỏ hay thanh nhắc cố định. Danh sách **Kiểm tra cấu hình** mặc định thu gọn; khi mở, mỗi mục vẫn có chủ đề, vị trí, hướng dẫn và nút đến đúng tab/phần chi tiết, cuộn và focus đúng ô. Giữ tooltip và `aria-invalid`/`aria-describedby` với mô tả ẩn bằng `sr-only` cho trợ năng; sửa hợp lệ thì tự hết lỗi. Lưu ý chuyên môn chung nằm trong mục thu gọn, không tính là mục thiếu.
- Chế độ tự cấu hình chi tiết không tự điền tên đề, môn, khối hoặc thời điểm. Khung trống mới có tên làm việc “Đề kiểm tra” để lưu nháp ngay, để trống môn/khối/thời điểm/nội dung chuyên môn; phân bổ 10 điểm chỉ là gợi ý có thể sửa. Cách chấm không tự xác nhận. Mô tả/gợi ý không được tự ghi thành nội dung; dữ liệu cũ vẫn giữ nguyên.
- Metadata điều hướng (`issues`, đích giao diện) chỉ được tính từ cấu hình hiện tại, **không lưu vào `matrix_json`**. Word nháp có vị trí và hướng dẫn sửa bằng chữ; file Word không điều khiển form web.

### 1.5. Luồng tạo nhanh từ mẫu và dùng lại hồ sơ

- `/exams/matrix` mới mặc định có hai nút **Mở khung Tiểu học / Mở khung THCS–THPT**, không bắt chọn mẫu Toán hoặc nhập metadata trước khi thấy tài liệu. Mẫu minh họa Toán đặt trong phần thu gọn. Khung THCS/THPT tham khảo phụ lục CV7991, Tiểu học theo ba mức TT27 với bố cục sản phẩm; không khẳng định một form Bộ bắt buộc dùng chung.
- Hiện có ba mẫu minh họa Toán 4/8/10 (nội dung và yêu cầu cần đạt để sửa), **chưa là thư viện chuyên môn đủ mọi môn/khối hoặc đã thẩm định**. Tạo cấu trúc theo phạm vi tự nhập chỉ phân bổ câu/điểm và để trống yêu cầu cần đạt, không tự bịa nội dung, không gọi AI.
- **Điền nội dung** là khung tài liệu có ô nhập tại chỗ: chủ đề và đơn vị nội dung nhập một lần, phản ánh sang đặc tả; chỉnh số câu nhiều lựa chọn/trả lời ngắn, thêm/xóa dòng và tự tính tổng. Chi tiết câu/điểm Đúng–Sai, tự luận có phần thu gọn riêng; đổi dạng/điểm mặc định/tỷ lệ trong **Chỉnh nâng cao**. Bảng rộng cuộn bên trong, không ép cả trang tràn màn hình. Bản xem trên web không cam kết phân trang y hệt Word.
- **Sửa biểu mẫu** tách khỏi nhập nội dung: đổi nhãn hồ sơ/ma trận/đặc tả/cột, A4 dọc/ngang, chữ ký và bật/tắt phần in. `documentProfile` lưu cùng `exams.matrix_json` trên Supabase và sao chép sâu khi dùng lại hồ sơ. Nút lưu mẫu mặc định chỉ lưu thiết lập (không lưu đề) vào localStorage với khóa theo userId + cấp học; tự áp dụng khi mở khung mới, không ghi đè khung của hồ sơ đã lưu. Chưa có đồng bộ mẫu mặc định đa thiết bị, nhập file DOCX, kéo thả cột, gộp ô hay trình soạn Word đầy đủ.
- `starterTemplate?: { id, name, contentReviewed }` lưu nguồn mẫu/bản sao và xác nhận rà soát. Không tự xác nhận; thay đổi thông tin/nội dung/cấu hình hoặc tải lại yêu cầu xác nhận lại trước lưu/xuất đã kiểm tra. Đây là xác nhận của giáo viên, không phải chứng nhận của Bộ/phần mềm. `competencyCodes?: string` ở dòng nội dung lưu tên/mã năng lực theo chương trình môn khi áp dụng, có trên Word.
- `/exams/matrix?copyFrom=<id>` đọc hồ sơ bằng session/RLS + `user_id`; không ghi DB khi mở. Bản sao có ID rỗng, lưu bằng `insert` thành hồ sơ mới; không ghi đè nguồn hoặc sao chép `exam_questions`. ID không đúng/không thuộc tài khoản/đã xóa trả 404 thay vì mở mẫu trắng gây nhầm lẫn.
- TT27 bổ sung kiểm tra phạm vi môn theo khối và bài giữa kỳ chỉ Toán/Tiếng Việt lớp 4–5; ôn tập/khác vẫn lưu/xuất nháp. Nhắc TT22 về thời lượng và TT89/2026 về đề chung lớp 5/9/12 đúng thời điểm, kiểm tra máy tính và kế hoạch giáo dục cá nhân; không coi các quy trình ngoài module đã được triển khai.
- Nguồn và nội dung đối chiếu chi tiết tại `C:\lophocso\docs\DOI_CHIEU_VAN_BAN.md`.

### 1.6. Thuật ngữ giao diện dành cho giáo viên

- Đúng/Sai: **Nhận định a, b, c, d**; không dùng một nhãn chung “Ý a” hoặc chỉ dùng “Mệnh đề” dễ thiên về môn Toán. Học sinh đánh giá mỗi nhận định là đúng hoặc sai; một nhận định có đáp án Sai vẫn được tính điểm khi học sinh chọn Sai đúng theo đáp án.
- Tự luận: **Phần trả lời**, **Ký hiệu phần trả lời**, **Điểm phần trả lời**; tương ứng các yêu cầu nhỏ và biểu điểm trong câu, không phải phần nhập đáp án của học sinh.
- Menu luôn có nhãn **Mức độ nhận thức**, mô tả mức đang chọn ngay bên dưới và tooltip. THCS/THPT hiển thị `Biết (Nhận biết) / Hiểu (Thông hiểu) / Vận dụng` để dễ hiểu; nhãn ngắn trong bảng/Word vẫn giữ `Biết / Hiểu / Vận dụng`.
- Tiểu học giữ `Mức 1 / Mức 2 / Mức 3`, bổ sung mô tả riêng TT27; không thay ba mức này bằng ba nhãn THCS/THPT.
- Mức độ mô tả hoạt động nhận thức/yêu cầu cần đạt, **không phải đáp án Đúng/Sai** và không đồng nhất với độ khó dễ/trung bình/khó. Mỗi nhận định/phần trả lời có thể mang mức khác nhau.
- Đây là cải tiến cách diễn đạt sản phẩm, không phải khẳng định quy định văn bản bắt buộc dùng riêng từ “nhận định”. Không đổi khóa `nhan_biet / thong_hieu / van_dung`, `question_type`, `parts`, `points` hay cách tính điểm; không cần migration SQL.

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
  scoringPolicy: 'per_statement' | 'progressive'; // Không mặc định; kế thừa cấu hình giáo viên xác nhận.
  statements: [
    TrueFalseStatement,
    TrueFalseStatement,
    TrueFalseStatement,
    TrueFalseStatement
  ];
}
export interface TrueFalseStatement {
  id: string;
  text: string;
  isTrue: boolean;
  topicRowId: string; // Liên kết đơn vị nội dung trong matrix_json.
  cognitiveLevel: 'nhan_biet' | 'thong_hieu' | 'van_dung';
  points?: number; // Bắt buộc khi chấm cộng điểm từng ý; không dùng như điểm độc lập khi lũy tiến.
}

// 3. short_answer
export interface ShortAnswerData {
  answer: string;            // Đáp án chuẩn, VD: "12.5" hoặc "12,5"
  acceptVariants?: string[]; // Các biến thể chấp nhận khi chấm tự động
}

// 4. essay
export interface EssayAnswer {
  rubric: string;            // Hướng dẫn chấm & biểu điểm chi tiết
  parts?: {
    id: string;
    label: string;
    topicRowId: string;
    cognitiveLevel: 'nhan_biet' | 'thong_hieu' | 'van_dung';
    points: number;
    rubric: string;
  }[];
}
```

---

## 3. Chấm `true_false_4` có chính sách tường minh (Code thuần)

Triển khai đã kiểm thử tại `C:\lophocso\web\src\lib\exams\scoring.ts`:
- Đầu vào có đúng 4 lựa chọn (`boolean | null`), 4 đáp án boolean, chính sách chấm và điểm tối đa; `null` là bỏ trống, không đổi thành `false`.
- `unconfirmed`: từ chối chấm. Không suy ra chính sách từ tên CV7991 hay TT27.
- `per_statement`: cộng điểm từng ý đúng; tổng điểm 4 ý phải bằng điểm tối đa của câu.
- `progressive`: tỷ lệ theo số ý đúng `0 / 0,1 / 0,25 / 0,5 / 1`, nhân với điểm tối đa. Chỉ áp dụng khi giáo viên xác nhận theo hướng dẫn phù hợp, không coi là quy tắc mặc định cho mọi bài kiểm tra định kỳ.
- Khi trộn, các thông tin id, đáp án, mức độ, điểm và liên kết yêu cầu cần đạt phải đi cùng câu/ý.
- Hàm hiện chưa nối vào bài thi online (Giai đoạn 2). Chấm điểm tổng bài TT27 phải có quy tắc đã duyệt trước khi triển khai, không dùng tự làm tròn tùy ý.

---

## 4. Quy cách Xuất File Word (`.docx`) của sản phẩm
Khi dùng thư viện `docx` tạo đề thi / ma trận / bảng đáp án:
- **Khổ giấy:** A4, lề chuẩn (Trên/Dưới 2cm, Trái 2.5–3cm, Phải 1.5–2cm).
- **Font chữ:** `Times New Roman` toàn bộ tài liệu; mục tiêu cỡ `13pt` cho đề, `12pt` cho bảng. Bản ma trận nhiều cột hiện dùng 10pt, nhãn mức 8,5pt để vừa A4 dọc; cần duyệt bản in thực tế với mẫu của đơn vị.
- **Phần Header đề thi (Bảng 2 cột không viền):**
  - Cột trái: `SỞ GD&ĐT ... / TRƯỜNG ...` (in hoa) + `ĐỀ KIỂM TRA ...`
  - Cột phải: `Môn: ... — Lớp: ...` + `Thời gian làm bài: ... phút` + `Mã đề: 101` (đóng khung nổi bật).
- **Phần Footer:**
  - Nếu user thuộc gói `free`: thêm dòng nhỏ `"Tạo bởi LopHocSo.vn (Bản dùng thử)"`.
  - Nếu user thuộc gói `pro`: không watermark, chỉ hiển thị số trang `Trang X / Y`.
- **Xuất kèm Bảng Đáp án Tổng hợp:** Xuất riêng 1 file hoặc trang cuối gồm bảng kẻ sẵn cột `Câu | Mã 101 | Mã 102 | Mã 103 | Mã 104` cho cả Trắc nghiệm A/B/C/D, Đúng/Sai (dạng `Đ-S-Đ-S`), và Trả lời ngắn.

