import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";

import { Suspense } from "react";

import { AppChrome } from "@/components/layout/app-chrome";
import { AppHeader } from "@/components/layout/app-header";
import { AuthHeader } from "@/components/layout/auth-header";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  subsets: ["latin", "vietnamese"],
});

export const metadata: Metadata = {
  title: "Trợ lý báo cáo siêu âm tim",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${beVietnamPro.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Suspense fallback={<AppHeader auth="pending" />}>
          <AppChrome>
            <AuthHeader />
          </AppChrome>
        </Suspense>
        {children}
      </body>
    </html>
  );
}
