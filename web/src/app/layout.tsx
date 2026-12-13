import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "LớpHọcSố — Không gian Soạn đề & Quản lý Lớp học cho Giáo viên",
  description:
    "Soạn Ma trận, Bản đặc tả & Trộn đề thi chuẩn Công văn 7991 / Thông tư 27, tổ chức Game ôn bài, Thi Online và Thi đua lớp học.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#f7f8fa] text-zinc-900 selection:bg-teal-100 selection:text-teal-900">
        {children}
      </body>
    </html>
  );
}
