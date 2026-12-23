"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import NotFound from "@/app/not-found";
import { PageContainer } from "@/components/layout/page-container";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { getMe } from "@/lib/api/admin";
import { ApiError, goToBlockedPage } from "@/lib/api/client";

import { AdminHeading, AdminSidebar } from "./admin-sidebar";
import type { SignedIn } from "./sidebar-account";

type State = "checking" | "admin" | "refused" | { error: string };

const BLOCKED = ["account_locked", "account_not_registered"];

/** Shows the admin pages to admins only; anyone else sees the ordinary 404 page. The API checks
 *  the permission again on every call, so this decides only what is on screen. */
export function AdminGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>("checking");
  const [account, setAccount] = useState<SignedIn | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getMe().then(
      (me) => {
        if (!active) return;
        setAccount({ name: me.name ?? undefined, email: me.email ?? undefined });
        setState(me.is_admin ? "admin" : "refused");
      },
      (error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && BLOCKED.includes(error.code)) {
          goToBlockedPage(error.code);
          return;
        }
        setState({ error: error instanceof ApiError ? error.message_vi : "Không kiểm tra được quyền quản trị." });
      },
    );
    return () => { active = false; };
  }, [attempt]);

  if (state === "refused") return <NotFound />;
  if (state === "admin") {
    return (
      <SidebarProvider className="min-h-0 flex-1" style={{ "--sidebar-width": "14rem" } as CSSProperties}>
        <AdminSidebar account={account} />
        <SidebarInset className="min-w-0">
          <PageContainer className="grid gap-4 py-5">
            <div className="flex items-center gap-2">
              {/* On a wider screen the toggle is in the sidebar itself. */}
              <SidebarTrigger className="-ml-1.5 text-panel-muted md:hidden" />
              <AdminHeading />
            </div>
            {children}
          </PageContainer>
        </SidebarInset>
      </SidebarProvider>
    );
  }
  return (
    <main className="flex-1">
      <PageContainer className="grid gap-4 py-6">
        {state === "checking" ? (
          <div role="status" aria-label="Đang kiểm tra quyền quản trị" className="grid gap-4">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-10 w-72" />
          </div>
        ) : (
          <div className="grid justify-items-start gap-2">
            <Alert variant="destructive">{state.error}</Alert>
            <Button variant="outline" size="sm" onClick={() => { setState("checking"); setAttempt((n) => n + 1); }}>
              Thử lại
            </Button>
          </div>
        )}
      </PageContainer>
    </main>
  );
}
