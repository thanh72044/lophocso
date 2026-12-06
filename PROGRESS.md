# Tiến Độ Dự Án LớpHọcSố (`PROGRESS.md`)

> Cập nhật file này cuối mỗi buổi làm việc để cửa sổ chat mới nắm đúng trạng thái hiện tại.

**Cập nhật lần cuối:** 2026-12-06  
**Giai đoạn hiện tại:** Giai đoạn 1 (MVP) — Bước 1.4: Ngân hàng Câu hỏi & Trợ lý AI (`/exams/[id]`, `/api/ai/generate-questions`)

---

## ✅ Đã hoàn thành
- [x] Chốt định hướng sản phẩm: **Web Trợ lý Giáo viên 4-trong-1** (trọng tâm Soạn Ma trận & Trộn đề chuẩn CV 7991 / TT 27 + Game ôn bài tại lớp + Thi Online + Thi đua & Nhận xét phụ huynh).
- [x] Chốt mô hình giá Freemium (tặng 5 lượt AI miễn phí, giới hạn Free 1 lớp / 20 HS / 15 HS vào game / trộn 2 mã đề; Pro 129k–149k/tháng hoặc gói Học kỳ / Combo lượt 59k).
- [x] Chốt hạ tầng: **Next.js + Supabase + Vercel + Gemini Free API**.
- [x] Tạo thư mục dự án `C:\lophocso`.
- [x] Tạo tài liệu kế hoạch [PLAN.md](PLAN.md).
- [x] Tạo script SQL khởi tạo database & RLS [supabase/schema.sql](supabase/schema.sql).
- [x] Tạo file mẫu biến môi trường [.env.example](.env.example).
- [x] Tạo bộ nhớ dự án `AGENTS.md`, `.clinerules` và `PROGRESS.md`.
- [x] Khởi tạo Git và đẩy mã nguồn lên GitHub Private repo (`https://github.com/thanh72044/lophocso.git`).
- [x] Khởi tạo Next.js (`web/`) với TypeScript, Tailwind CSS, ESLint, App Router (`src/`) và cài các thư viện (`@supabase/supabase-js`, `@supabase/ssr`, `@google/genai`, `docx`, `exceljs`, `lucide-react`).
- [x] **Hoàn tất Giai đoạn 0:** Tạo Project Supabase (Singapore), chạy `supabase/schema.sql`, lấy Gemini API Key, cấu hình `web/.env.local`, cấu hình Redirect URL và deploy bản khung thành công lên Vercel (`Root Directory = web`).
- [x] **Bước 1.1 (MVP):** Xác thực & Hồ sơ Giáo viên (`/login`, `/reset-password`, `/dashboard`, `/auth/callback`, `/auth/signout`, `src/proxy.ts` bảo vệ route; có nút xem/ẩn mật khẩu, quên & đổi mật khẩu; hỗ trợ phân quyền `role = 'admin'` full access; Dashboard 2 cột kèm bảng tra cứu nhanh CV 7991 và cập nhật tên giáo viên/trường).
- [x] **Bước 1.2 (MVP):** Quản lý Lớp học & Học sinh (`/classes`, thêm/sửa/xóa lớp, menu chọn Khối Lớp 1–12, tùy chọn tích bật/tắt chia Tổ 1–4 theo từng lớp, Import từ file `.xlsx`/`.csv`/tải file mẫu hoặc dán nhanh từ Excel, nút quay về trang chủ, áp dụng giới hạn gói Free 1 lớp / 20 HS).
- [x] **Bước 1.3 (MVP):** Công cụ Dựng Ma trận & Bản Đặc tả chuẩn mới (`/exams`, `/exams/matrix` — 100% code thuần 0đ AI; hỗ trợ CV 7991 & TT 27, tích bật/tắt từng dạng câu hỏi, nhãn tiếng Việt rõ ràng + chú giải mức độ, tự cân tròn 10,00 điểm, tự sinh Bản Đặc tả và xuất file Word `.docx` khổ A4 dọc kèm khung ký duyệt BGH / Tổ trưởng / Người ra đề chống tách trang).

---

## ⏳ Việc cần làm tiếp theo (Giai đoạn 1 — MVP)
- [ ] **Bước 1.4:** Ngân hàng Câu hỏi & Trợ lý AI (`/exams/[id]`, `/api/ai/generate-questions`, đổi số câu tương tự).
- [ ] **Bước 1.5:** Máy Trộn Đề & Xuất File Word chuẩn (`/api/exams/[id]/export`).

---

## 📝 Ghi chú / Vấn đề cần nhớ
- Thư mục `web/` đang dùng Next.js 16.5.0 (`src/proxy.ts` thay cho `middleware.ts`, bật `cacheComponents: true` nên các Server Component đọc `cookies()`/`searchParams` cần bọc trong `<Suspense>`); khi deploy Vercel nhớ set **Root Directory = `web`**.
- Production URL đang chạy trên Vercel: `https://lophocso-beta.vercel.app`.
- Khi cần bật đăng nhập Google 1 chạm, cần thêm Google Client ID & Secret trong Supabase (`Authentication -> Providers -> Google`); hiện tại đăng nhập Email/Mật khẩu + Quên/Đổi mật khẩu đang hoạt động bình thường.
- Nếu cần nâng một tài khoản thành Admin (`role = 'admin'`), chạy câu lệnh `alter table public.profiles add column if not exists role ...` và `update public.profiles set role = 'admin', plan = 'pro', ai_credits = 9999 where email = '...'` trong Supabase SQL Editor.
- Khi làm Bước 1.4–1.5 (`exam_questions`), cần hỗ trợ đủ 4 dạng: `multiple_choice`, `true_false_4`, `short_answer`, `essay` theo chuẩn `docs/CHUAN_DE_THI.md`.

