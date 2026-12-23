import { AccountsTable } from "@/components/admin/accounts-table";

// AdminGate shows this page only after the permission check, so it is never prerendered.
export const instant = false;

export default function AdminAccountsPage() {
  return <AccountsTable />;
}
