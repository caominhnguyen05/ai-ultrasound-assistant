import { AdminOverview } from "@/components/admin/overview";

// AdminGate shows this page only after the permission check, so it is never prerendered.
export const instant = false;

export default function AdminOverviewPage() {
  return <AdminOverview />;
}
