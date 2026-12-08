import { Suspense } from "react";
import type { SubscriberStatus } from "@prisma/client";
import { SubscribersDirectory } from "@/components/subscribers/SubscribersDirectory";
import { requireAuth } from "@/lib/auth-helpers";
import {
  getSubscriberFormOptions,
  getSubscribers,
  normalizePageSize,
} from "@/lib/subscribers";

interface SubscribersPageProps {
  searchParams: Promise<{
    search?: string;
    areaId?: string;
    packageId?: string;
    status?: string;
    page?: string;
    pageSize?: string;
  }>;
}

const VALID_STATUSES = new Set(["ACTIVE", "SUSPENDED", "DISCONNECTED"]);

async function SubscribersLoader({ searchParams }: SubscribersPageProps) {
  await requireAuth();

  const resolvedParams = await searchParams;
  const search = resolvedParams.search ?? "";
  const areaId = resolvedParams.areaId ?? "ALL";
  const packageId = resolvedParams.packageId ?? "ALL";
  const rawStatus = resolvedParams.status ?? "ALL";
  const status: SubscriberStatus | "ALL" = VALID_STATUSES.has(rawStatus)
    ? (rawStatus as SubscriberStatus)
    : "ALL";
  const parsedPage = Number(resolvedParams.page ?? "1");
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const parsedPageSize = Number(resolvedParams.pageSize ?? "25");
  const pageSize = normalizePageSize(
    Number.isFinite(parsedPageSize) ? parsedPageSize : undefined
  );

  const [subscribersResult, formOptions] = await Promise.all([
    getSubscribers({ search, areaId, packageId, status, page, pageSize }),
    getSubscriberFormOptions(),
  ]);

  return (
    <SubscribersDirectory
      items={subscribersResult.items}
      totalCount={subscribersResult.totalCount}
      page={subscribersResult.page}
      pageSize={subscribersResult.pageSize}
      totalPages={subscribersResult.totalPages}
      currencySymbol={subscribersResult.currencySymbol}
      areas={formOptions.areas}
      packages={formOptions.packages}
      initialFilters={{
        search,
        areaId,
        packageId,
        status,
      }}
    />
  );
}

export default function SubscribersPage({ searchParams }: SubscribersPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      }
    >
      <SubscribersLoader searchParams={searchParams} />
    </Suspense>
  );
}
