import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AuthHeader } from "@/components/layout/auth-header";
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
        <Suspense fallback={<AppHeader auth="pending" />}>
          <AuthHeader />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
