import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { AppHeader } from "@/components/layout/app-header";
import { SyntheticBanner } from "@/components/layout/synthetic-banner";
import "./globals.css";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin", "vietnamese"],
});

export const metadata: Metadata = {
  title: "Trợ lý báo cáo siêu âm tim",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <SyntheticBanner />
        <AppHeader />
        {children}
      </body>
    </html>
  );
}
