import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LớpHọcSố — Trợ lý Giáo viên 4-trong-1",
  description:
    "Soạn Ma trận, Bản đặc tả & Trộn đề thi chuẩn Công văn 7991 / Thông tư 27, tổ chức Game ôn bài, Thi Online và Thi đua lớp học.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
