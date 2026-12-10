# AGENTS.md — Ngữ cảnh & Quy tắc Dự án `LopHocSo`

> File này lưu toàn bộ bối cảnh, quyết định sản phẩm và quy tắc làm việc đã thống nhất để **mọi cửa sổ chat / AI agent mới** mở tại `C:\lophocso` hiểu ngay dự án mà không cần giải thích lại từ đầu.

---

## 1. Tổng quan Sản phẩm
- **Tên dự án:** LớpHọcSố (`lophocso`)
- **Đối tượng mục tiêu:** Giáo viên các cấp tại Việt Nam (Tiểu học, THCS, THPT) — bán trực tiếp cho **từng tài khoản giáo viên** (Freemium), không đi đường đấu thầu B2B vào Ban Giám Hiệu trường công.
- **Bài toán cốt lõi:**
  1. **Soạn Ma trận, Bản đặc tả & Trộn đề thi chuẩn mới** (**Công văn 7991** cho THCS/THPT với 4 dạng câu hỏi: *Nhiều lựa chọn A/B/C/D, Đúng/Sai 4 ý a/b/c/d, Trả lời ngắn, Tự luận*; và **Thông tư 27** cho Tiểu học).
     - *Lý do chọn đề thi thay vì chỉ làm giáo án 5512/2345:* Giáo án dễ bị giáo viên tải file Word về rồi sửa lại dùng cho năm sau; còn đề thi mỗi kỳ/mỗi lớp đều phải ra câu hỏi mới + trộn nhiều mã đề + bảng đáp án mới.
  2. **Trình chiếu Ôn bài & Game Thi Đấu tại lớp:** Dùng ngay bộ câu hỏi đã tạo để:
     - *Lớp có điện thoại:* Quét QR / nhập PIN 6 số vào làm trắc nghiệm Realtime (tới 60 HS).
     - *Lớp CẤM điện thoại:* Chiếu lên Tivi + **Vòng quay may mắn gọi tên học sinh** / chia đội theo Tổ.
  3. **Giao đề thi Online tự chấm + Bảng sao thi đua & Phiếu nhận xét gửi Zalo Phụ huynh.**

---

## 2. Mô hình Kinh doanh (Freemium — 0đ vốn AI ban đầu)
- **Gói Miễn Phí (`0đ`):**
  - Tối đa **1 lớp** / **20 học sinh**.
  - Trộn tối đa **2 mã đề** (có watermark nhỏ ở chân trang).
  - Phòng Game Live / Thi Online tối đa **15 học sinh**.
  - Tặng **5 lượt AI** đầu tiên *(không tặng 12 lượt để tránh clone Gmail và tốn API)*.
  - Khóa xuất Excel bảng điểm & link báo cáo phụ huynh.
- **Gói Trả Phí:**
  - **Combo nạp lượt:** `59.000đ / 20 lượt AI & xuất đề` (dễ chốt khách mới).
  - **Gói Thuê Pro:** `129.000đ – 149.000đ / tháng` hoặc `450.000đ – 550.000đ / học kỳ` (mở không giới hạn lớp, 60 HS/lớp, trộn 4–12 mã đề sạch, 60–80 lượt AI/tháng để chống share tài khoản).

---

## 3. Tech Stack & Kiến trúc (Đã chốt)
- **Thư mục code web:** `C:\lophocso\web` (Next.js App Router + TypeScript + Tailwind CSS).
- **Database, Auth & Realtime:** **Supabase** (PostgreSQL + Google/Email Auth + Realtime cho Game Live). Schema nằm tại `supabase/schema.sql`.
- **Deploy / Public Hosting:** **Vercel** (set **Root Directory = `web`**).
- **AI (0đ giai đoạn đầu):** **Gemini Free API** (`@google/genai`) chạy **chỉ trên Server Route** (`/api/ai/...`).
  - *Nguyên tắc tiết kiệm token:* Mọi phần tính toán Ma trận tròn 10 điểm, bảng Đặc tả, trộn câu/đảo đáp án, xuất file `.docx` (`docx` package) phải làm bằng **code thuần (0đ AI)**. Chỉ gọi AI khi cần sinh câu hỏi mới hoặc đổi số liệu câu hỏi / gợi ý nhận xét.
- **Thanh toán tự động (Giai đoạn 3):** VietQR + Webhook SePay/Casso.

---

## 4. Quy tắc Phối hợp với Chủ Dự Án
- Giao tiếp bằng **tiếng Việt**, ngắn gọn, rõ ràng, giải thích dễ hiểu từng bước (tránh nhồi quá nhiều lý thuyết trừu tượng).
- Khi **commit Git**, luôn viết commit message bằng **tiếng Việt có dấu, rõ ràng**, nêu cụ thể nội dung vừa thay đổi (VD: `Cập nhật giao diện Dashboard 2 cột và bảng tra cứu CV 7991`).
- Trước task xem handoff/status đầu `PROGRESS.md`; không đọc toàn bộ lịch sử mặc định. Đọc `PLAN.md`, `docs/CHUAN_DE_THI.md` và tài liệu khác chỉ khi liên quan, chỉ mở mục cần dùng. Với task Cline/context, xem `C:\lophocso\.cline\HANDOFF.md`. Sau mỗi hạng mục đáng kể ghi kết quả/test/bước kế tiếp ngắn gọn.
- Không tự ý để lộ hoặc ghi hardcode API keys / secrets vào mã nguồn; mọi key chỉ đọc từ biến môi trường (`.env.local` / Vercel Environment Variables).
- Không sửa lan man ngoài phạm vi bước đang làm; hoàn thành gọn từng phần trong lộ trình `PLAN.md`.

