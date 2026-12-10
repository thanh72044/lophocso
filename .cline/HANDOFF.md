# Handoff gọn — Cline/context & lỗi ngắt stream

## Ưu tiên hiện tại
- Chủ dự án tạm gác redesign Ma trận vì giao diện chưa đạt yêu cầu. Không tiếp tục chỉnh UI, hoàn nguyên hay commit/push nếu chưa được yêu cầu.
- Đã xác minh lại: `HEAD` và remote-tracking `origin/main` cùng ở `b6e4aed` (`cập nhật lại giao diện`); không fetch/push trong lượt này. Bản UI đã có trong commit đó, không còn là diff chưa commit như bàn giao cũ. Khi tiếp tục luôn kiểm tra `git status --short` trước.
- Việc hiện tại là giảm context và phân loại lỗi Cline; chưa có diagnostic log đủ để kết luận nguyên nhân cụ thể của lỗi HTTP/2.

## Cline context
- Ảnh người dùng cho thấy bộ đếm khoảng **252k / 128k** và hộp **“Compact the current task?”**. Điều này báo context task đang vượt giới hạn hiển thị; không chứng minh nguyên nhân lỗi mạng.
- Tài liệu Cline hiện tại: `/smol` (alias `/compact`) nén lịch sử nhưng tiếp tục task hiện tại; `/newtask` tạo task mới và handoff tóm tắt. Gõ `/` để xác nhận command khả dụng ở phiên bản cài đặt.
- Auto Compact tự tóm tắt gần limit ở model hỗ trợ; docs nói model khác có thể quay về truncate thường. Không thấy ngưỡng cố định được nêu.
- Model OpenAI-compatible/custom: Cline Settings → Model Configuration → Context Window size; chỉ nhập limit do model/provider công bố, không tăng ước đoán. Không áp field này mặc định cho model built-in.
- `Auto Compact`, lệnh compact thủ công và stream/network disconnect là ba vấn đề khác nhau.
- Task này đã qua nhiều lần ngắt/nén: ưu tiên mở task mới từ prompt bên dưới. Không cố gửi “tiếp tục” vô hạn trong cùng một chat.

## Cline stream/network
- Chưa xác minh version Cline trên máy từ thư mục VS Code extension chuẩn; không đoán UI/settings theo version. Screenshot xác nhận có giao diện Cline nhưng không đủ xác định version/provider.
- Docs Cline hiện tại: extension VS Code dùng proxy settings tích hợp của VS Code. Chỉ kiểm tra `http.proxy` hoặc TLS/proxy khi log có dấu hiệu tương ứng; không tắt `http.proxyStrictSSL` tùy tiện.
- Nếu lặp lỗi: thử prompt ngắn; ghi giờ, provider/model, thao tác cuối và lỗi đã che secrets. Mở View → Output, chọn Cline nếu có; Help → Toggle Developer Tools → Console. Kiểm tra VS Code/network/VPN/firewall/provider. Không lưu log chứa API key/token/cookie vào Git.
- Hướng dẫn retry ở Cline API dành cho người gọi API, không tự suy là extension IDE có cùng retry setting.

## Quy trình giảm context cho mọi task dự án
1. Xem đúng handoff/status đầu `PROGRESS.md`, không đọc toàn bộ lịch sử mặc định.
2. `PLAN.md`, `docs/CHUAN_DE_THI.md` và guide Next.js chỉ đọc khi task liên quan; dùng tìm kiếm + đoạn dòng.
3. Chia task lớn thành phần; sau milestone ghi ngắn mục tiêu, file, thay đổi, test thực sự chạy, lỗi còn lại, bước tiếp.
4. Trước `/smol` hoặc `/newtask`, ghi handoff ở `PROGRESS.md`/file này; không đưa toàn transcript/log vào context.

## Trạng thái môi trường xác minh
- Runbook thực hiện tại `C:\lophocso\.cline\rules\cline-reliability.md`.
- Rules dự án đã đổi để chỉ đọc tài liệu liên quan: `C:\lophocso\.clinerules`, `C:\lophocso\AGENTS.md`, `C:\lophocso\web\AGENTS.md`.
- Chưa tìm thấy manifest Cline trong `C:\Users\ASUS\.vscode\extensions` lúc rà soát; VS Code có thể dùng profile/extensions path khác. Version vẫn chưa xác minh.
- Chưa đổi setting VS Code/model/network; cần version, provider/model, lỗi chính xác hoặc log đã khử secrets trước khi hướng dẫn setting version-specific.
- Chủ dự án đã xác nhận dùng **OpenAI Compatible qua Base URL/API trung gian**. Chưa biết model ID, giới hạn context/max output cấu hình, hostname dịch vụ và phiên bản Cline. Không mặc định lỗi HTTP/2 do VS Code hoặc đề xuất tăng context tùy ý; cần đối chiếu khả năng thực tế của endpoint trung gian.
- Hỏi phương án không dùng Cline: đề xuất thử Continue VS Code extension làm đối chứng với cùng endpoint/model; docs Continue cho phép OpenAI-compatible bằng `provider: openai`, `apiBase`, model và API key. Nếu custom endpoint không hỗ trợ OpenAI Responses API, kiểm tra `useResponsesApi: false` theo docs. Cần endpoint hỗ trợ SSE streaming và native tool/function calling cho agent mode. CLI Aider là đối chứng bổ sung; hướng dẫn OpenAI-compatible dùng `OPENAI_API_BASE`, `OPENAI_API_KEY`, model `openai/<model-name>`. Roo Code docs thông báo extension đóng cửa ngày 2026-05-15, không nên chọn cài mới. Cài client khác chưa chứng minh sửa được lỗi nếu nguyên nhân ở API trung gian; thử cùng model với prompt ngắn để khoanh vùng. Link chính thức: `https://docs.continue.dev/customize/model-providers/top-level/openai`, `https://docs.continue.dev/`, `https://aider.chat/docs/llms/openai-compat.html`, `https://docs.roocode.com/`.
- Chủ dự án làm rõ đang dùng **Google Antigravity**. Phân biệt Antigravity IDE/app (host) với Antigravity Google extension (agent của Google chạy trong VS Code/IDE khác). Tài liệu Google nêu extension Google cho VS Code; Antigravity Marketplace là kho plugin agent (MCP/skills/rules/hooks), không phải kho extension VS Code. Tài liệu chính thức không xác nhận Continue cài/chạy được trong standalone Antigravity IDE. Continue hiện có Open VSX listing `https://open-vsx.org/extension/Continue/continue`, nhưng registry listing không tự chứng minh tương thích host. Khuyến nghị ít rủi ro: chạy VS Code chính thức song song, cài Continue và cấu hình API trung gian độc lập bằng provider `openai`, `apiBase`, model, key riêng. Agent mode cần tool calling; backend phải hỗ trợ API/protocol tương ứng. Có thể thử extension trong Antigravity chỉ khi IDE có hỗ trợ extension VS Code, nhưng không hướng dẫn cài ép nếu chưa xác minh.
- Google Antigravity FAQ cấm đưa Antigravity entitlements/credentials (OAuth/token) trực tiếp vào Continue/Cline/third-party tools, hoặc biến Antigravity runtime thành raw model proxy cho client khác. Nếu dùng Continue/Cline thì chỉ dùng API key/entitlement được cấp riêng bởi dịch vụ trung gian; không lấy OAuth/credits Antigravity làm API key cho bên thứ ba. Gọi Antigravity CLI `agy -p`/ACP theo cách không sửa runtime là con đường tích hợp Google được FAQ cho phép, nhưng dùng model/quota Antigravity, không biến thành custom OpenAI-compatible proxy.
- Google docs BYOK được đối chiếu nói API key riêng là Gemini Developer API, custom `GOOGLE_GEMINI_BASE_URL` chỉ cho CLI; tài liệu nêu API Keys setting không áp dụng IDE extensions. Không thấy bằng chứng built-in Antigravity IDE nhận arbitrary OpenAI-compatible Base URL. Nguồn: `https://antigravity.google/docs/faq/`, `https://antigravity.google/docs/ide/extensions/`, `https://antigravity.google/docs/ide/extensions/vscode/`, `https://antigravity.google/docs/marketplace/`, `https://antigravity.google/docs/models/`, `https://docs.continue.dev/customize/model-providers/top-level/openai`, `https://docs.continue.dev/reference`, `https://open-vsx.org/extension/Continue/continue`.
- `web/package.json` đặt `npm test` dùng `node --test --test-reporter=dot`; đã thử trực tiếp trên Node 24.13.1, 68/68 đạt, output chỉ một dòng dấu chấm.
- Thêm `npm run test:verbose` để xem chi tiết khi cần. Lượt xác minh 2026-12-10: `npm test` 68/68, lint và TypeScript đạt; không chạy lại build vì không sửa source/Next.js config.
- Working tree hiện có thay đổi `.clinerules`, `AGENTS.md`, `PROGRESS.md`, `web/AGENTS.md`, `web/package.json` và thư mục `.cline/` mới; chưa commit các thay đổi reliability này. Không thay UI, secrets, proxy hay setting model.

## Prompt mở task mới khi chat cũ/compact liên tục lỗi

```text
Làm việc tại C:\lophocso. Đọc phần trạng thái đầu C:\lophocso\PROGRESS.md và C:\lophocso\.cline\HANDOFF.md; kiểm tra git status/diff. Ưu tiên xử lý Cline bị ngắt stream/context, không sửa UI Ma trận. Quy trình giảm context đã áp dụng và test đã đạt; không lặp các kiểm tra tốn thời gian nếu chưa có thay đổi liên quan. Bước còn thiếu: xác minh phiên bản Cline, provider/model và log lỗi đã che bí mật, rồi khoanh vùng với một prompt ngắn ở task mới.
```

Nếu `/smol`/`/newtask` không chạy được, dùng nút tạo task mới rồi dán prompt này. Mở task mới không hoàn nguyên file; không dùng Restore/Reset để chữa giới hạn context.