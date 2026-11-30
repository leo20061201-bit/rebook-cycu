import type { Metadata } from "next";
import "./globals.css";
import { RebookProvider } from "@/context/RebookContext";
import { ChatProvider } from "@/context/ChatContext";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "RE:BOOK｜書適圈 — 中原大學校園二手書交易與圖鑑平台",
  description:
    "專為中原大學（CYCU）學生設計的校園二手教科書圖鑑、AI 辨識上架與教材循環利用平台。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&family=Noto+Sans+TC:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        className="min-h-full flex flex-col"
        style={{ background: "var(--bg)", color: "var(--text-main)", fontFamily: "var(--font-sans)" }}
      >
        <RebookProvider>
          <ChatProvider>
            <Navbar />
            <main className="flex-1 pb-24 md:pb-12">{children}</main>
            <Footer />
          </ChatProvider>
        </RebookProvider>
      </body>
    </html>
  );
}
