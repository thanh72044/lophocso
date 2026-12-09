# Kế Hoạch Xây Dựng Dự Án: LớpHọcSố (`lophocso`)
**Mô hình:** Trợ lý Giáo viên 4-trong-1 (Soạn Ma trận & Trộn đề chuẩn mới 7991/TT27 + Game ôn bài tại lớp + Thi Online + Thi đua & Nhận xét phụ huynh)  
**Kinh doanh:** Freemium (Miễn phí giới hạn → Nâng cấp gói Pro 129k–149k/tháng, gói Học kỳ, hoặc Combo lượt)  
**Hạ tầng:** Next.js (App Router + TypeScript + Tailwind CSS) + **Supabase** (DB / Auth / Realtime) + **Vercel** (Deploy / Hosting)

---

## 1. Cấu trúc Thư mục Dự án (`C:\lophocso`)

```text
C:\lophocso\
├── PLAN.md                  # Tài liệu kế hoạch tổng thể này
├── .env.example             # Mẫu biến môi trường (Supabase, Gemini, SePay)
├── supabase\
│   └── schema.sql           # Script SQL khởi tạo toàn bộ bảng & RLS trên Supabase
└── web\                     # (Sẽ khởi tạo Next.js tại đây ở Bước 1)
```

> **Lưu ý khi khởi tạo Next.js:** Để tránh lỗi thư mục không rỗng của `create-next-app`, hãy tạo app Next.js vào thư mục con `web` (`npx create-next-app@latest web`). Khi deploy lên Vercel, chỉ cần chọn **Root Directory = `web`**.

---

## 2. Lộ trình Thực hiện Chi tiết (3 Giai đoạn)

### Giai đoạn 0: Chuẩn bị Tài khoản & Khởi tạo Môi trường (Ngày 1)
1. **Supabase (`supabase.com`):**
   - Tạo Project mới (chọn Region gần Việt Nam nhất: **Singapore** `ap-southeast-1`).
   - Vào **SQL Editor** → copy toàn bộ nội dung file `supabase/schema.sql` chạy để tạo bảng.
   - Vào **Authentication → Providers**: Bật **Google OAuth** (hoặc Email/Password trước cho nhanh khi dev).
   - Lấy 3 key: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
2. **Google AI Studio (`aistudio.google.com`):**
   - Tạo API Key **Gemini Free** (`GEMINI_API_KEY`) — chi phí 0đ cho giai đoạn dev & demo.
3. **Khởi tạo Code Next.js & Deploy thử lên Vercel:**
   - Chạy tại `C:\lophocso`:
     ```bash
     npx create-next-app@latest web --typescript --tailwind --eslint --app --src-dir
     cd web
     npm install @supabase/supabase-js @supabase/ssr @google/genai docx exceljs lucide-react
     ```
   - Đẩy lên GitHub private repo → kết nối **Vercel**, set **Root Directory = `web`**, nhập các biến môi trường trong `.env.example` để có link `https://...vercel.app` chạy thử ngay từ ngày đầu.

---

### Giai đoạn 1: Phiên bản MVP — "Ra mắt & Bán được ngay" (Tuần 1 – Tuần 2)
*Mục tiêu: Giải quyết nỗi đau lớn nhất của giáo viên (Ma trận + Trộn đề chuẩn mới 7991/TT27 + AI sinh/đổi số câu hỏi) để mang đi cho 5–10 giáo viên test thử.*

1. **Xác thực & Hồ sơ Giáo viên (`/login`, `/dashboard`):**
   - Đăng nhập Google / Email qua Supabase Auth.
   - Tự động tạo bản ghi trong bảng `profiles` với `plan = 'free'`, `ai_credits = 5`.
   - Hiển thị thanh trạng thái gói cước & số lượt còn lại trên header.

2. **Quản lý Lớp học & Học sinh (`/classes`):**
   - Tạo/sửa/xóa lớp (*VD: 8A1, 9A2*), chia Tổ (1–4).
   - **Tính năng Import nhanh 5 giây:** Ô `<textarea>` cho phép giáo viên copy cột Họ và tên từ Excel dán vào → tự tách từng dòng thành danh sách học sinh.
   - Áp dụng giới hạn Free: tối đa 1 lớp, 20 học sinh/lớp.

3. **Công cụ Dựng Ma trận & Bản Đặc tả chuẩn mới (`/exams/matrix` — 100% code thuần, 0đ AI):**
    - Chọn chế độ THCS/THPT hoặc Tiểu học; **mẫu do sản phẩm cung cấp chỉ để tham khảo**, không áp một cấu trúc bắt buộc cho mọi môn/lớp. Ghi căn cứ, môn, khối, thời điểm, cách chấm áp dụng.
    - Mỗi dòng: Chủ đề → Đơn vị nội dung → Yêu cầu cần đạt từng mức. THCS/THPT dùng Biết–Hiểu–Vận dụng; Tiểu học dùng Mức 1–2–3 với mô tả riêng TT27.
    - Luồng **Mở khung có sẵn → Điền nội dung trong tài liệu → Lưu/xuất Word**; khung trống Tiểu học và THCS/THPT không gắn với môn cụ thể. Tiêu đề, bảng và khung ký dựng sẵn; chỉnh biểu mẫu tách riêng (tên cột/tiêu đề, phần in, chữ ký, A4 dọc/ngang), lưu cùng hồ sơ và dùng lại qua bản sao. Mẫu mặc định tách theo tài khoản/cấp học trên trình duyệt hiện tại, chưa đồng bộ mặc định đa thiết bị. Chỉnh nâng cao giữ cấu hình chuyên môn. Ba ví dụ Toán 4/8/10 chỉ minh họa chưa thẩm định, không gọi AI; thư viện nội dung chuyên môn phải xây và duyệt riêng. Nguồn và giới hạn tại `C:\lophocso\docs\DOI_CHIEU_VAN_BAN.md`.
    - Hỗ trợ bật/tắt 4 dạng thức; điểm riêng từng câu/ý tự luận, mức độ từng ý Đúng/Sai. Phân biệt tổng câu với lệnh hỏi/ý. Không mặc định chấm lũy tiến.
    - Cách gọi rõ cho giáo viên: Đúng/Sai có 4 **nhận định**, tự luận có **phần trả lời**; menu có nhãn **Mức độ nhận thức**, giải thích tại chỗ và phân biệt với đáp án/độ khó. Giữ các khóa dữ liệu cũ.
    - Tính tổng 10 điểm và tỷ lệ theo cấu hình; kiểm tra nội dung bắt buộc, biểu điểm và tỷ lệ mục tiêu nếu có. Tách lưu/xuất nháp với đã kiểm tra cấu hình; vẫn cần giáo viên duyệt chuyên môn.
    - Mẫu THCS/THPT mới khớp mục tiêu tham khảo 40–30–30; mẫu TT27 không ép tỷ lệ cố định. Dữ liệu cũ giữ nguyên điểm, bổ sung thông tin còn thiếu trước khi hoàn thiện.

4. **Ngân hàng Câu hỏi & Trợ lý AI (`/exams/[id]`):**
   - Tự thêm hoặc sửa câu hỏi theo 4 dạng thức chuẩn (hỗ trợ hiển thị công thức Toán KaTeX).
   - **Nút AI Sinh câu hỏi theo Ma trận:** Gọi API route `/api/ai/generate-questions` (trên Server Vercel, kiểm tra còn `ai_credits` mới cho gọi, ép Gemini trả về JSON schema chuẩn 4 dạng câu hỏi).
   - **Nút "Đổi số / Tạo câu tương tự":** Giữ nguyên dạng bài nhưng đổi số liệu/ngữ cảnh để tránh trùng đề cũ.

5. **Máy Trộn Đề & Xuất File Word chuẩn (`/api/exams/[id]/export`):**
   - Chọn số mã đề cần trộn (`101, 102, 103, 104...`):
     - Free: tối đa 2 mã đề, gắn dòng watermark nhỏ ở footer.
     - Pro: 4–12 mã đề sạch.
   - Thuật toán trộn đảo câu trong từng phần, đảo A/B/C/D cho trắc nghiệm nhiều lựa chọn, đảo 4 ý a/b/c/d cho câu Đúng/Sai, tự sinh **Bảng đáp án tổng hợp**.
   - Dùng thư viện `docx` xuất file `.docx` (font *Times New Roman*, cỡ 13–14, căn lề chuẩn in A4) tải về ngay.

---

### Giai đoạn 2: Tính năng Tương tác & Giữ chân hàng tuần (Tuần 3 – Tuần 4)
*Mục tiêu: Biến bộ câu hỏi ở Giai đoạn 1 thành công cụ dạy trực tiếp trên lớp & thi online — lý do khiến giáo viên phải gia hạn hàng tháng.*

1. **Chế độ Trình chiếu trên Tivi (Lớp CẤM điện thoại — `/play/[examId]/host`):**
   - Chiếu từng câu hỏi to rõ lên màn hình lớp.
   - Tích hợp **Vòng quay may mắn** lấy danh sách học sinh từ `/classes`, hoặc **Chia đội theo Tổ** để cộng điểm trực tiếp trên màn hình.
2. **Phòng Game Live quét QR (Lớp CÓ điện thoại — dùng Supabase Realtime):**
   - Tạo mã PIN 6 số + QR code.
   - Học sinh mở `/join` nhập PIN + Tên (không cần đăng nhập) → vào phòng chờ.
   - Trả lời trắc nghiệm realtime, bảng xếp hạng nhảy điểm trực tiếp.
   - **Bảo mật đáp án:** Chỉ chấm điểm ở API route trên server (`/api/game/answer`), tuyệt đối không gửi đáp án đúng về trình duyệt học sinh.
   - Áp dụng giới hạn: Free tối đa 15 HS/phòng; Pro tối đa 60 HS/phòng.
3. **Giao Đề Thi Online về nhà (`/test/[shareCode]`):**
   - Đặt thời gian làm bài, hạn nộp, tự chấm cả dạng Đúng/Sai 4 ý & Trả lời ngắn.
   - Dashboard giáo viên thống kê bảng điểm Excel + **Top 5 câu cả lớp sai nhiều nhất**.

---

### Giai đoạn 3: Thi đua, Báo cáo Phụ huynh & Thu tiền Tự động (Tuần 5 – Tuần 6)
1. **Bảng Sao Thi đua Hàng ngày (`/classes/[id]/behavior`):**
   - Chấm 1 chạm trên điện thoại (*Phát biểu +1, Quên bài -1, Trực nhật tốt +2...*).
2. **Phiếu Nhận xét & Link gửi Zalo Phụ huynh (`/reports`):**
   - Tổng hợp điểm thi + điểm thi đua của từng em → bấm 1 nút nhờ AI gợi ý lời nhận xét cá nhân hóa → tạo link/ảnh phiếu đẹp để gửi phụ huynh.
3. **Nâng cấp Gói & Thanh toán VietQR Tự động (`/pricing` + `/api/webhooks/sepay`):**
   - Hiển thị gói Nạp lượt (`59k/20 lượt`), Gói Tháng (`129k/tháng`), Gói Học kỳ (`450k`).
   - Sinh mã VietQR kèm mã nội dung chuyển khoản riêng (`LOPHOCSO <order_code>`).
   - Webhook SePay/Casso bắn về Vercel API route → kiểm tra chữ ký/API key → tự động cập nhật `profiles.plan = 'pro'` hoặc cộng thêm `ai_credits`.

---

## 3. Lưu ý Quan trọng khi Dùng Supabase + Vercel
- **Bảo mật dữ liệu (RLS):** Toàn bộ bảng của giáo viên phải bật Row Level Security (`auth.uid() = user_id`) để đảm bảo tách biệt hoàn toàn giữa các tài khoản.
- **Chống treo Supabase Free:** Supabase Free tự tạm dừng nếu 7 ngày không có truy vấn. Khi có người dùng thật hãy nâng lên gói Pro ($25/tháng) hoặc dùng khi có doanh thu.
- **Bảo vệ API Key AI:** Chỉ gọi Gemini ở Server Route (`/api/...`), **tuyệt đối không** để lộ key ở code Frontend (`NEXT_PUBLIC_...`).
- **Tối ưu Vercel Timeout:** Vercel Hobby giới hạn thời gian xử lý API (10s mặc định, cấu hình được tới 60s cho Serverless Functions) — nên chia nhỏ tác vụ AI (VD: sinh 5–10 câu một lượt thay vì nhồi 50 câu trong 1 request).

