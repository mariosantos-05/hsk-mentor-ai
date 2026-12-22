import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HSK Mentor AI — HSK 3.0 Chinese Teacher & Brazil Exam Radar",
  description:
    "Full-stack Mandarin HSK 3.0 study platform featuring complete HSK 1–9 vocabulary collections, daily word rotation, AI-powered HSK exam preparation, and live 2027 Brazil test center schedules.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Noto+Serif+SC:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
