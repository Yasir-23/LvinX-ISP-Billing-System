import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SuperAdminOverviewClient } from "@/components/super-admin/SuperAdminOverviewClient";
import {
  getForceLogoutRedirectUrl,
  requireSuperAdmin,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { getPlatformOverview } from "@/lib/super-admin";

async function SuperAdminOverviewLoader() {
  try {
    await requireSuperAdmin();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect(getForceLogoutRedirectUrl(error));
    }
    redirect("/");
  }

  const overview = await getPlatformOverview();
  return <SuperAdminOverviewClient overview={overview} />;
}

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-9 w-72 animate-pulse rounded-lg bg-slate-200" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
            <div className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
            <div className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
            <div className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
          </div>
          <div className="h-72 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
        </div>
      }
    >
      <SuperAdminOverviewLoader />
    </Suspense>
  );
}
