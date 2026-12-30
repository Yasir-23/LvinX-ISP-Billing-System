import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Role } from "@prisma/client";
import { SessionTimeoutGuard } from "@/components/auth/SessionTimeoutGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import {
  getForceLogoutRedirectUrl,
  requireAuth,
} from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";

async function DashboardAuthShell({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  let user;
  try {
    user = await requireAuth();
  } catch (error) {
    redirect(getForceLogoutRedirectUrl(error));
  }

  let ispName = process.env.NEXT_PUBLIC_APP_NAME ?? "LvinX ISP Billing";
  if (user.role === Role.SUPER_ADMIN) {
    ispName = "LvinX Platform";
  } else if (user.organizationId) {
    const setting = await prisma.companySetting.findUnique({
      where: { organizationId: user.organizationId },
      select: { ispName: true },
    });
    if (setting?.ispName) {
      ispName = setting.ispName;
    } else if (user.organizationName) {
      ispName = user.organizationName;
    }
  } else {
    redirect(getForceLogoutRedirectUrl());
  }

  return (
    <DashboardShell
      ispName={ispName}
      user={{
        id: user.id,
        name: user.name,
        role: user.role,
        impersonatedBy: user.impersonatedBy,
      }}
    >
      <SessionTimeoutGuard userId={user.id} />
      {children}
    </DashboardShell>
  );
}

function DashboardShellSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 lg:pl-64">
      <div className="h-16 border-b border-slate-200 bg-white px-6" />
      <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6 lg:p-8">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
          <div className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
          <div className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
          <div className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <DashboardAuthShell>{children}</DashboardAuthShell>
    </Suspense>
  );
}
