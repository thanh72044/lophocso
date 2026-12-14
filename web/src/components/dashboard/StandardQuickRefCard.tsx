"use client";

import { useState } from "react";
import type { StandardType } from "@/lib/exams/matrix";
import { BookOpen } from "lucide-react";

interface StandardQuickRefCardProps {
  initialStandard: StandardType;
}

export function StandardQuickRefCard({
  initialStandard,
}: StandardQuickRefCardProps) {
  const [tab, setTab] = useState<StandardType>(initialStandard);

  return (
    <section className="bento-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
          <BookOpen className="h-4 w-4 text-teal-600" />
          Tra cứu nhanh Chuẩn đề
        </h2>
        <div
          className="inline-flex rounded-lg border border-zinc-200 bg-[#f7f8fa] p-0.5 text-[11px] font-semibold"
          role="tablist"
          aria-label="Chọn văn bản chuẩn đề"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "cv7991"}
            onClick={() => setTab("cv7991")}
            className={`rounded-md px-2 py-1 transition ${
              tab === "cv7991"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            CV 7991
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "tt27"}
            onClick={() => setTab("tt27")}
            className={`rounded-md px-2 py-1 transition ${
              tab === "tt27"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            TT 27
          </button>
        </div>
      </div>

      {tab === "cv7991" ? (
        <>
          <div className="space-y-2 text-xs">
            {[
              { label: "I.1 Trắc nghiệm A/B/C/D", score: "~3,0 điểm" },
              { label: "I.2 Đúng / Sai (4 ý a,b,c,d)", score: "~2,0 điểm" },
              { label: "I.3 Trả lời ngắn", score: "~2,0 điểm" },
              { label: "II. Tự luận", score: "~3,0 điểm" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-xl bg-[#f7f8fa] px-3 py-2"
              >
                <span className="font-medium text-zinc-700">{item.label}</span>
                <span className="font-semibold text-teal-700">{item.score}</span>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-teal-200/70 bg-teal-50/60 p-3 text-xs text-teal-950">
            <p className="font-semibold">
              Thang điểm lũy tiến câu Đúng/Sai 4 ý:
            </p>
            <div className="mt-1.5 grid grid-cols-2 gap-1 text-[11px] text-teal-800">
              <span>• Đúng 1 ý: 0,10 điểm</span>
              <span>• Đúng 2 ý: 0,25 điểm</span>
              <span>• Đúng 3 ý: 0,50 điểm</span>
              <span>• Đúng 4 ý: 1,00 điểm</span>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-2 text-xs">
            {[
              { label: "Mức 1 — Nhận biết, nhắc lại", score: "Cơ bản" },
              { label: "Mức 2 — Kết nối, sắp xếp", score: "Thông hiểu" },
              { label: "Mức 3 — Vận dụng giải quyết vấn đề", score: "Nâng cao" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-xl bg-[#f7f8fa] px-3 py-2"
              >
                <span className="font-medium text-zinc-700">{item.label}</span>
                <span className="font-semibold text-teal-700">{item.score}</span>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-teal-200/70 bg-teal-50/60 p-3 text-xs text-teal-950">
            <p className="font-semibold">Lưu ý Điều 7 Thông tư 27 (Tiểu học):</p>
            <ul className="mt-1.5 space-y-1 text-[11px] text-teal-800">
              <li>• Thang điểm 10, không cho điểm thập phân trên bài chấm.</li>
              <li>• Không ép cứng 1 tỷ lệ chung; linh hoạt theo môn &amp; lớp.</li>
              <li>• Giữa kỳ I/II áp dụng cho Toán &amp; Tiếng Việt lớp 4–5.</li>
            </ul>
          </div>
        </>
      )}
    </section>
  );
}

