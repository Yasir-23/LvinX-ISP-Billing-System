import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { OrganizationDetailClient } from "@/components/super-admin/OrganizationDetailClient";
import {
  getForceLogoutRedirectUrl,
  requireSuperAdmin,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { getOrganizationDetail } from "@/lib/super-admin";

interface OrganizationDetailPageProps {
  params: Promise<{ id: string }>;
}

async function OrganizationDetailLoader({
  params,
}: OrganizationDetailPageProps) {
  try {
    await requireSuperAdmin();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect(getForceLogoutRedirectUrl(error));
    }
    redirect("/");
  }

  const { id } = await params;
  const detail = await getOrganizationDetail(id);

  if (!detail) {
    notFound();
  }

  return <OrganizationDetailClient detail={detail} />;
}

export default function OrganizationDetailPage({
  params,
}: OrganizationDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-12 w-72 animate-pulse rounded-lg bg-slate-200" />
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
      <OrganizationDetailLoader params={params} />
    </Suspense>
  );
}
