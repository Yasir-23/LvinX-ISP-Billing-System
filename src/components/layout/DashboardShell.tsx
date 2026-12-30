"use client";

import { useCallback, useState } from "react";
import type { Role } from "@prisma/client";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { clearSessionTimeoutStorage } from "@/components/auth/SessionTimeoutGuard";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { Button } from "@/components/ui/button";
import type { ImpersonatorInfo } from "@/types/next-auth";

interface DashboardShellProps {
  ispName: string;
  user: {
    id: string;
    name: string;
    role: Role;
    impersonatedBy?: ImpersonatorInfo | null;
  };
  children: React.ReactNode;
}

export function DashboardShell({
  ispName,
  user,
  children,
}: DashboardShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isReturning, setIsReturning] = useState(false);
  const handleCloseMobile = useCallback(() => setMobileOpen(false), []);
  const handleOpenMobile = useCallback(() => setMobileOpen(true), []);

  const handleReturnToSuperAdmin = async () => {
    setIsReturning(true);
    try {
      const response = await fetch("/api/super-admin/stop-impersonation", {
        method: "POST",
        headers: {
          Accept: "application/json",
        },
      });
      const data = (await response.json()) as {
        redirectTo?: string;
        error?: string;
      };
      if (!response.ok || !data.redirectTo) {
        toast.error(data.error ?? "Failed to end impersonation session.");
        setIsReturning(false);
        return;
      }
      clearSessionTimeoutStorage();
      window.location.assign(data.redirectTo);
    } catch {
      toast.error("Failed to end impersonation session.");
      setIsReturning(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        ispName={ispName}
        role={user.role}
        mobileOpen={mobileOpen}
        onCloseMobile={handleCloseMobile}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        {user.impersonatedBy && (
          <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 md:px-6">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                Viewing as <strong className="font-semibold">{user.name}</strong> (
                <span className="font-medium">{ispName}</span>) — Impersonated by{" "}
                <span className="font-medium">
                  {user.impersonatedBy.name || "Super Admin"}
                </span>
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isReturning}
              onClick={handleReturnToSuperAdmin}
              className="h-7 border-amber-300 bg-white px-2.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
            >
              {isReturning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowLeft className="h-3.5 w-3.5" />
              )}
              Return to Super Admin
            </Button>
          </div>
        )}

        <Topbar
          userName={user.name}
          userRole={user.role}
          onOpenMobile={handleOpenMobile}
        />

        <main className="flex-1">
          <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6 lg:p-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
