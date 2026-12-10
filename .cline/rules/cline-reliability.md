---
paths:
  - ".cline/rules/**"
  - ".vscode/**"
---

# Cline: context và khôi phục task

Áp dụng khi task hỏi về Cline, context window, Compact, mất kết nối hoặc bàn giao chat. Handoff bền vững của repo ở `../HANDOFF.md`.

## Giảm context
- Chỉ đọc tài liệu và đoạn code liên quan; tìm kiếm trước, tránh đưa toàn bộ file dài, ảnh chụp, hay output test/build dài vào context.
- Chia task lớn thành phần độc lập. Sau mỗi phần đáng kể, ghi `PROGRESS.md` ngắn: mục tiêu, file, thay đổi, test thực sự đã chạy, lỗi còn lại, bước tiếp theo.
- Khi context gần đầy, cập nhật handoff trước. Dùng `/smol` (alias `/compact`) để tiếp tục cùng task; dùng `/newtask` để sang task mới với handoff. Gõ `/` để xác nhận lệnh có trong phiên bản hiện cài.
- `/smol` thu gọn lịch sử hội thoại; không khắc phục lỗi mạng. `/newtask` mở context mới; hãy lưu tiến độ vào file trước.
- Checkpoint lưu snapshot file trong shadow Git. Tùy restore mode, có thể khôi phục file, xóa phần task sau checkpoint, hoặc cả hai; đây là rollback, không phải handoff bền vững hay Git chính.
- Có thể chủ động bàn giao khoảng 60–70% bộ đếm thay vì chờ đầy. Đây là mốc vận hành đề xuất, **không phải ngưỡng Auto Compact của Cline**; bộ đếm chỉ là ước lượng, cần chừa chỗ cho tool output và phản hồi tiếp theo.
- Không đính kèm cả thư mục dự án bằng `@`, transcript hoặc log dài khi chỉ cần vài file/đoạn lỗi. Context lớn hơn không đồng nghĩa agent làm chính xác hơn.
- `npm test` dùng reporter `dot` để output gọn; không thay thế kiểm tra exit code. Khi cần tên test/chi tiết lỗi, dùng `npm run test:verbose` hoặc `node --test --test-reporter=spec <đường-dẫn-test>` trong `C:\lophocso\web`.

## Khi compact cũng lỗi hoặc task đã quá dài
1. Lưu tất cả file đang sửa và handoff ngắn xuống đĩa; nếu agent không phản hồi được, dùng handoff gần nhất và kiểm tra working tree ở chat mới.
2. Mở task mới bằng nút tạo task của Cline, không phụ thuộc `/newtask` thành công. Chỉ mở task không hoàn nguyên code; không chọn Restore/Reset để chữa đầy context.
3. Dán prompt ngắn bên dưới, **không dán toàn bộ hội thoại cũ**:

```text
Làm việc tại C:\lophocso. Đọc phần trạng thái đầu C:\lophocso\PROGRESS.md và C:\lophocso\.cline\HANDOFF.md. Kiểm tra git status/diff để xác minh trạng thái thật; chỉ đọc thêm tài liệu/code liên quan. Tiếp tục mục ưu tiên trong handoff, không lặp task đã xong hoặc chỉnh giao diện đang tạm gác.
```

4. Nếu chat mới vẫn lỗi ngay với prompt ngắn, chuyển sang chẩn đoán stream/provider; tiếp tục nén chat cũ không đủ xử lý.

## Khi chat/stream bị ngắt
1. Không cho rằng task đã hoàn tất. Kiểm tra `git status --short`, diff và `PROGRESS.md`; chỉ tin kết quả tool đã trả thành công.
2. Tiếp tục từ working tree thật; đừng lặp nguyên task hoặc chạy lại các bước tốn thời gian không cần thiết.
3. Nếu lỗi tái diễn, gửi prompt ngắn để phân loại. Ghi giờ, provider/model, thao tác cuối và lỗi chính xác; không ghi API key/token/cookie/Authorization. Chỉ chia sẻ vài dòng log đã che bí mật.
4. Chẩn đoán tùy bản VS Code: mở **View → Output**, chọn channel Cline nếu có; kiểm tra **Help → Toggle Developer Tools → Console**. Tài liệu Cline hiện hành chỉ xác nhận VS Code extension dùng proxy tích hợp VS Code; không giả định mọi bản có cùng channel/log UI.
5. Kiểm tra mạng, VPN/firewall/proxy và tình trạng provider. Extension VS Code dùng proxy tích hợp của VS Code. Chỉ đụng `http.proxy` hoặc `http.proxyStrictSSL` nếu log chỉ đúng proxy/TLS; không tắt xác thực SSL để chữa lỗi chung.
6. Thử model/provider khác (nếu được cấp quyền) để phân biệt lỗi provider riêng với kết nối chung. Không suy từ lỗi HTTP/2 chung ra nguyên nhân duy nhất.
7. Thử từng thay đổi một với prompt ngắn giống nhau: task mới → mạng khác/VPN (nếu có thể) → provider/model khác. Ghi kết quả để khoanh vùng; một lần thành công chưa chứng minh đã sửa dứt điểm. Không mặc định tắt HTTP/2, TLS hay tăng timeout khi chưa xác định thành phần phát lỗi.

Thông tin chẩn đoán tối thiểu: phiên bản VS Code/Cline (xem Extensions), provider, model ID, giờ xảy ra lỗi, chat mới hay cũ, và 5–10 dòng lỗi đã che bí mật. Không đọc/xuất toàn bộ settings hoặc globalState vì có thể chứa secrets. `/reportbug` nếu phiên bản có hỗ trợ; xem và khử bí mật trước khi gửi báo cáo.

## Bộ đếm context vượt giới hạn model
- Ảnh người dùng gửi hiển thị khoảng **252k / 128k**; đây là cảnh báo context vượt mức, tự nó không chẩn đoán nguyên nhân network.
- Với model OpenAI-compatible/custom, **Cline Settings → Model Configuration → Context Window size** là trường cấu hình được hướng dẫn provider nêu. Chỉ đặt theo limit chính thức của model; model built-in không nhất thiết cho chỉnh trường này.
- Auto Compact theo docs tự tóm tắt gần ngưỡng; một số model không hỗ trợ sẽ dùng truncation tiêu chuẩn. Docs không nêu một ngưỡng token cố định. Không nhầm manual `/smol`, Auto Compact và stream disconnect.
- Hướng dẫn retry/backoff ở Cline API dành cho người gọi **Cline API**; không suy đó là setting retry của extension IDE.

## Handoff tối thiểu trước khi nén/chuyển task
Ghi vào `PROGRESS.md` tối đa một đoạn ngắn gồm: `Mục tiêu | Trạng thái/commit | File đã đổi | Test pass/fail/chưa chạy | Lỗi còn lại | Bước tiếp theo`. Không chép transcript hay log dài; thêm đường dẫn log/artifact khi cần.

## Nguồn chính thức đã đối chiếu
- Slash commands: https://docs.cline.bot/core-workflows/using-commands
- Cấu hình context cho OpenAI-compatible: https://docs.cline.bot/provider-config/openai-compatible
- Proxy theo extension/CLI: https://docs.cline.bot/troubleshooting/networking-and-proxies
- Quy tắc có điều kiện: https://docs.cline.bot/customization/cline-rules

Tên nút/settings có thể khác theo phiên bản; không coi các đường dẫn lưu trữ VS Code chuẩn là chắc chắn đúng với mọi profile, bản portable hoặc remote.