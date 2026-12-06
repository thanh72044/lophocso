# Tiến Độ Dự Án LớpHọcSố (`PROGRESS.md`)

> Cập nhật file này cuối mỗi buổi làm việc để cửa sổ chat mới nắm đúng trạng thái hiện tại.

**Cập nhật lần cuối:** 2026-12-06  
**Giai đoạn hiện tại:** Giai đoạn 0 — Chuẩn bị tài khoản & khởi tạo bộ khung dự án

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

---

## ⏳ Việc cần làm tiếp theo (Giai đoạn 0)
- [ ] Tạo Project mới trên **Supabase** (region Singapore `ap-southeast-1`).
- [ ] Chạy file `supabase/schema.sql` trong Supabase SQL Editor.
- [ ] Lấy API Key miễn phí từ **Google AI Studio** (`aistudio.google.com`).
- [ ] Tạo file `web/.env.local` từ `.env.example` và kết nối deploy bản khung đầu tiên lên **Vercel** (Root Directory = `web`).

---

## 📝 Ghi chú / Vấn đề cần nhớ
- Thư mục `web/` đã được khởi tạo bằng Next.js 16.5.0 (`src/` + Tailwind CSS + TypeScript); khi deploy Vercel nhớ set **Root Directory = `web`**.
- Khi làm phần đề thi CV 7991 cần hỗ trợ đủ 4 dạng: `multiple_choice`, `true_false_4`, `short_answer`, `essay`.

