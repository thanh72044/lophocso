<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Context-efficient workflow

- Xem handoff/status đầu `C:\lophocso\PROGRESS.md`; không đọc toàn bộ lịch sử mặc định. Chỉ đọc tài liệu dự án/Next.js và source code liên quan đúng task. Với Cline/context xem `C:\lophocso\.cline\HANDOFF.md`. Tránh output/log khổng lồ nếu chưa cần.
- Khi task dài hoặc sắp nén context, ghi trạng thái thật, file đã sửa, test pass/fail/chưa chạy, lỗi còn lại và bước kế tiếp vào `PROGRESS.md` rồi dùng `/smol` hoặc `/newtask` theo runbook `C:\lophocso\.cline\rules\cline-reliability.md`.
- Sau gián đoạn, kiểm tra working tree/diff và kết quả lệnh trước khi tiếp tục; không giả định hành động/test đã hoàn thành.
