import { ActionLog } from "@/components/admin/action-log";

// AdminGate shows this page only after the permission check, so it is never prerendered.
export const instant = false;

export default function AdminActionsPage() {
  return <ActionLog />;
}
