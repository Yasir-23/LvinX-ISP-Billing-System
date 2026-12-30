import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { SubscriberProfileView } from "@/components/subscribers/SubscriberProfileView";
import {
  getForceLogoutRedirectUrl,
  requireTenantAuth,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import {
  getSubscriberFormOptions,
  getSubscriberProfile,
} from "@/lib/subscribers";

interface SubscriberProfilePageProps {
  params: Promise<{ id: string }>;
}

async function SubscriberProfileLoader({
  params,
}: SubscriberProfilePageProps) {
  let organizationId: string;
  try {
    const ctx = await requireTenantAuth();
    organizationId = ctx.organizationId;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect(getForceLogoutRedirectUrl(error));
    }
    redirect("/super-admin");
  }

  const { id } = await params;
  const [profile, formOptions] = await Promise.all([
    getSubscriberProfile(organizationId, id),
    getSubscriberFormOptions(organizationId),
  ]);

  if (!profile) {
    notFound();
  }

  return (
    <SubscriberProfileView
      profile={profile}
      areas={formOptions.areas}
      packages={formOptions.packages}
    />
  );
}

export default function SubscriberProfilePage({
  params,
}: SubscriberProfilePageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-8 w-40 animate-pulse rounded bg-slate-200" />
          <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
            <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
            <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          </div>
        </div>
      }
    >
      <SubscriberProfileLoader params={params} />
    </Suspense>
  );
}
