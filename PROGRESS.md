# Tiến Độ Dự Án LớpHọcSố (`PROGRESS.md`)

> Cập nhật file này cuối mỗi buổi làm việc để cửa sổ chat mới nắm đúng trạng thái hiện tại.

**Cập nhật lần cuối:** 2026-12-08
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
- [x] **Bước 1.3 (MVP):** Công cụ Dựng Ma trận & Bản Đặc tả (`/exams`, `/exams/matrix` — 100% code thuần 0đ AI; hai chế độ CV 7991 & TT27, tích bật/tắt từng dạng câu hỏi, nhãn tiếng Việt + chú giải mức độ, tự tính và cảnh báo tổng điểm, tổng hợp Bản Đặc tả và xuất Word `.docx` A4 dọc kèm khung ký duyệt BGH / Tổ trưởng / Người ra đề chống tách trang).
- [x] **Rà soát Bước 1.3 (07/12/2026):** Đổi cách diễn đạt thành **mẫu tham khảo**, không coi đủ 10 điểm là đã đúng chuẩn; sửa mẫu THCS/THPT mới khớp tỷ lệ tham khảo 40–30–30, không tự đổi điểm đề cũ. Tiểu học dùng Mức 1–2–3 với mô tả riêng TT27, không ép tỷ lệ cố định.
- [x] **Ma trận phiên bản 2:** Lưu trong `exams.matrix_json` (không cần migration SQL); mỗi dòng có chủ đề, đơn vị nội dung, yêu cầu cần đạt theo mức. Câu Đúng/Sai có mức độ từng ý; tự luận có điểm riêng từng câu/ý; phân biệt số câu với lệnh hỏi/ý. Thêm thời điểm, căn cứ, cách chấm Đúng/Sai chưa xác nhận / cộng điểm từng ý / lũy tiến và tỷ lệ mục tiêu tùy chọn.
- [x] **Kiểm tra và xuất hồ sơ:** Tách lưu/xuất bản nháp với đã kiểm tra cấu hình. Báo thiếu thông tin, sai khối/chế độ, lệch tổng điểm/biểu điểm/tỷ lệ. Word có yêu cầu từng mức, chi tiết phân bổ câu/ý và điểm; bản nháp đánh dấu rõ và liệt kê cần bổ sung, giữ watermark Free và khung ký duyệt.
- [x] **Kiểm thử hồi quy:** Thêm `npm test` dùng Node test runner + TypeScript hiện có, 18 kiểm thử về tính điểm, đọc/ghi dữ liệu cũ/mới, validation, chấm Đúng/Sai, đọc nội dung file DOCX, render và cập nhật dữ liệu qua component mới. Đã đạt 18/18, `npm run lint`, `tsc --noEmit --incremental false`, `npm run build`; chạy thử production local thấy `/login` trả 200 và `/exams/matrix` chuyển 307 về đăng nhập khi chưa xác thực.
- [x] **Chỉ dẫn bổ sung bản nháp (07/12/2026):** Cảnh báo có tên chủ đề, đường dẫn vị trí, hướng dẫn sửa và nút bấm đến đúng ô; tự chuyển tab Ma trận/Bản đặc tả, mở phần Chi tiết đang thu gọn, cuộn và focus. Thêm viền đỏ, lỗi tại chỗ, tooltip và mô tả trợ năng cho ô thiếu/sai; thanh cuối trang có số mục còn thiếu, quay về danh sách và đến mục đầu tiên. Tách lưu ý chuyên môn chung khỏi lỗi cần sửa, Word nháp có vị trí/hướng dẫn sửa. Không đổi JSON, database hay quy tắc chấm điểm.
- [x] **Kiểm thử chỉ dẫn bản nháp:** Tổng 28/28 kiểm thử đạt (10 kiểm thử mới cho đích điều hướng, component, focus/mở phần thu gọn, trạng thái ô lỗi và Word). Đã đạt lint, TypeScript và production build. Chrome headless dùng profile tạm riêng trên HTML dựng từ component và CSS build (390×844) xác nhận focus ô, viền đỏ và tự mở `details`; chưa thử luồng đăng nhập/lưu thật hay tương tác React đầy đủ trên Vercel.
- [x] **Rà soát trước commit (07/12/2026):** Đọc lại diff và 12 tệp trong phạm vi chỉ dẫn bản nháp; chạy lại 28/28 test, lint, TypeScript, production build và kiểm tra khoảng trắng đều đạt. So sánh logic kiểm tra phiên bản trước/sau trên 1.000 cấu hình (368 hợp lệ, 632 chưa hợp lệ): điều kiện hoàn thiện và lưu ý chung không thay đổi. Kiểm tra tệp stage không có `.env`, đầu ra build hoặc chuỗi khớp các mẫu khóa bí mật đã quét; không thêm thư viện hay thay SQL. Chủ dự án cho phép commit cục bộ, không push/deploy trong bước này.
- [x] **Làm rõ thuật ngữ cho giáo viên (07/12/2026):** Đúng/Sai dùng **Nhận định a–d**, tự luận dùng **Phần trả lời**, menu có nhãn **Mức độ nhận thức** và giải thích ngay bên dưới/tooltip. THCS/THPT hiển thị Biết (Nhận biết) / Hiểu (Thông hiểu) / Vận dụng khi nhập liệu; bảng vẫn giữ nhãn ngắn, Tiểu học giữ Mức 1–2–3 với mô tả riêng TT27. Nêu rõ đây không phải đáp án Đúng/Sai hay nhãn dễ–khó; đồng bộ cảnh báo, thống kê đơn vị đánh giá và file Word. Không đổi khóa JSON, schema, điểm hoặc thuật toán tính.
- [x] **Kiểm thử thuật ngữ:** Tổng 34/34 test đạt (6 test mới cho nhãn, chú giải, trợ năng, cập nhật đúng level, giữ JSON/điểm và Word); lint, TypeScript, production build đạt. Kiểm tra Chrome với profile tạm riêng, HTML từ component và CSS build ở viewport chính xác 390px/1280px cho cả hai chế độ: ô nhập nằm trong màn hình, không tràn ngang, nhãn/mô tả được liên kết. Chưa thử tương tác React đầy đủ hoặc lưu production ở đợt này. Phần thuật ngữ đã commit tại `24fe21c` và có trên `origin/main`; chưa xác minh deploy của commit này.
- [x] **Tinh gọn màn hình Ma trận/Bản đặc tả (07/12/2026):** Bỏ chữ/nền/viền đỏ của ô thiếu và thanh nhắc cố định cuối trang; danh sách kiểm tra và hướng dẫn dài mặc định thu gọn, vẫn bấm đến đúng ô khi cần. Đề mới để trống tên, môn, khối, thời điểm và cách chấm chưa xác nhận; dùng placeholder/gợi ý màu mờ, chữ bình thường khi đã chọn. Định nghĩa từng mức nằm trong placeholder yêu cầu cần đạt, không tự ghi vào nội dung. Thêm trạng thái thời điểm rỗng trong JSON, phân biệt với Khác/Ôn tập và giữ nguyên lựa chọn đề cũ; không sửa SQL, điểm, quota hay thuật toán chấm. Giữ mô tả trợ năng và kiểm tra điều kiện lưu/xuất đã kiểm tra; lưu/xuất nháp vẫn dùng được. Đồng bộ `docs/CHUAN_DE_THI.md`.
- [x] **Kiểm thử giao diện tinh gọn:** Tổng 40/40 test đạt (6 test mới cho đề mới/đã lưu, chọn/bỏ chọn, placeholder, thu gọn và giữ điều kiện hoàn thiện); `npm run lint`, TypeScript và production build đạt. Chrome headless với profile tạm riêng, HTML render từ component và CSS production ở 390px/1280px cho cả CV7991/TT27 xác nhận màu gợi ý xám, chữ đã chọn đậm, ô thiếu viền trung tính, mô tả lỗi được ẩn, mở/đóng danh sách được và không tràn ngang. Chưa thử tương tác React đầy đủ hoặc lưu bằng tài khoản thật. Phần giao diện tinh gọn đã commit tại `6efd454` và có trên `origin/main`; chưa xác minh deploy của commit này.

---

## ⏳ Việc cần làm tiếp theo (Giai đoạn 1 — MVP)
- [ ] **Bước 1.4:** Ngân hàng Câu hỏi & Trợ lý AI (`/exams/[id]`, `/api/ai/generate-questions`, đổi số câu tương tự).
- [ ] **Bước 1.5:** Máy Trộn Đề & Xuất File Word chuẩn (`/api/exams/[id]/export`).
- [ ] Đối chiếu văn bản gốc/phụ lục và hướng dẫn hiện hành tại đơn vị; bổ sung thư viện mẫu chuyên môn theo môn–khối–thời điểm đã được giáo viên thẩm định, kiểm thử lưu/mở trên Supabase bằng tài khoản thật và duyệt bản in bằng Word.

---

## 📝 Ghi chú / Vấn đề cần nhớ
- Thư mục `web/` đang dùng Next.js 16.5.0 (`src/proxy.ts` thay cho `middleware.ts`, bật `cacheComponents: true` nên các Server Component đọc `cookies()`/`searchParams` cần bọc trong `<Suspense>`); khi deploy Vercel nhớ set **Root Directory = `web`**.
- Production URL đang chạy trên Vercel: `https://lophocso-beta.vercel.app`.
- Khi cần bật đăng nhập Google 1 chạm, cần thêm Google Client ID & Secret trong Supabase (`Authentication -> Providers -> Google`); hiện tại đăng nhập Email/Mật khẩu + Quên/Đổi mật khẩu đang hoạt động bình thường.
- Nếu cần nâng một tài khoản thành Admin (`role = 'admin'`), chạy câu lệnh `alter table public.profiles add column if not exists role ...` và `update public.profiles set role = 'admin', plan = 'pro', ai_credits = 9999 where email = '...'` trong Supabase SQL Editor.
- Khi làm Bước 1.4–1.5 (`exam_questions`), cần hỗ trợ đủ 4 dạng: `multiple_choice`, `true_false_4`, `short_answer`, `essay` theo chuẩn `docs/CHUAN_DE_THI.md`.
- Kiểm tra cấu hình không phải chứng nhận chuyên môn/pháp lý. Chưa xác minh toàn văn gốc trực tuyến trong lượt rà soát; các cấu trúc 3–2–2–3, tỷ lệ 40–30–30 là mẫu của sản phẩm, không mặc định cho mọi môn/lớp. Chưa tự kiểm tra thời lượng riêng từng môn, môn/thời điểm kiểm tra được áp dụng ở từng khối Tiểu học, nội dung/đáp án thực tế.
- Điểm mức độ Đúng/Sai lũy tiến hiện chia đều điểm tối đa cho 4 ý **chỉ để phân bổ ma trận**, không phải biểu điểm độc lập; luôn cảnh báo trên giao diện/Word. Hàm `web/src/lib/exams/scoring.ts` đã có nhưng chưa nối vào thi online. TT27 chưa áp dụng quy tắc tự làm tròn điểm bài.
- JSON cũ giữ nguyên tổng điểm/số câu/mô tả; cần bổ sung đơn vị nội dung, yêu cầu từng mức, căn cứ/thời điểm/cách chấm trước khi xuất bản đã kiểm tra. Tải lại hoặc sửa cấu hình sẽ yêu cầu rà soát lại; bản nháp vẫn lưu/xuất được.
- Bản rà soát ma trận ở commit `b364cb2` đã được chủ dự án thông báo deploy; kiểm tra URL production thấy `/login` trả 200 và `/exams/matrix` chuyển 307 về đăng nhập khi chưa xác thực, chưa xác nhận lưu bằng tài khoản thật. Đợt chỉ dẫn cảnh báo đã commit `c556a03` (**Bổ sung điều hướng và hướng dẫn sửa cảnh báo bản nháp**); sau đó kiểm tra nhánh `main` trên origin có commit này và chủ dự án xác nhận đã thấy giao diện mới. Phần thuật ngữ đã commit `24fe21c`, phần tinh gọn giao diện đã commit `6efd454`; chưa xác minh deploy hai commit này.
- **Đối chiếu Git (08/12/2026):** Trước khi cập nhật tài liệu này, working tree sạch, không có tệp sửa đổi/staged/untracked chưa commit. `HEAD`, `origin/main` và nhánh `main` kiểm tra trực tiếp trên GitHub đều ở `6efd454f4eab26f72133b9b493dbc684c78bd90f`: toàn bộ mã nguồn hiện có đã commit và push. Các ghi chú “chưa commit/push” của hai phần trên đã cũ và đã được sửa; không thay đổi mã nguồn hoặc chạy lại bộ kiểm thử trong lượt đối chiếu này.

