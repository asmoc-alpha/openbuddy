import type { Metadata } from "next";
import "@openbuddy/ui/styles/globals.css";

export const metadata: Metadata = {
  title: "OpenBuddy",
  description: "一个完全 AI 驱动的可塑工作台平台",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN">
      <body className="min-h-svh antialiased">{children}</body>
    </html>
  );
}
