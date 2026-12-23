import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminGate } from "@/components/admin/admin-gate";

export const metadata: Metadata = { title: "Quản trị – Trợ lý báo cáo siêu âm tim" };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  // The tabs read the address, which must stream inside Suspense.
  return (
    <Suspense fallback={null}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}
