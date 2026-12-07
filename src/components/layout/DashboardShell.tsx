"use client";

import { useCallback, useState } from "react";
import type { Role } from "@prisma/client";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";

interface DashboardShellProps {
  ispName: string;
  user: {
    id: string;
    name: string;
    role: Role;
  };
  children: React.ReactNode;
}

export function DashboardShell({
  ispName,
  user,
  children,
}: DashboardShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const handleCloseMobile = useCallback(() => setMobileOpen(false), []);
  const handleOpenMobile = useCallback(() => setMobileOpen(true), []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        ispName={ispName}
        role={user.role}
        mobileOpen={mobileOpen}
        onCloseMobile={handleCloseMobile}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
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
