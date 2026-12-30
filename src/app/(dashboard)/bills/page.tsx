import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { BillStatus } from "@prisma/client";
import { BillsManager } from "@/components/bills/BillsManager";
import {
  getForceLogoutRedirectUrl,
  requireTenantAuth,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { getBills } from "@/lib/bills";
import { normalizePageSize } from "@/lib/subscribers";

interface BillsPageProps {
  searchParams: Promise<{
    search?: string;
    billingMonth?: string;
    status?: string;
    areaId?: string;
    page?: string;
    pageSize?: string;
  }>;
}

const VALID_STATUSES = new Set<string>(["UNPAID", "PARTIAL", "PAID", "VOID"]);

async function BillsLoader({ searchParams }: BillsPageProps) {
  let user;
  let organizationId: string;
  try {
    const ctx = await requireTenantAuth();
    user = ctx.user;
    organizationId = ctx.organizationId;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect(getForceLogoutRedirectUrl(error));
    }
    redirect("/super-admin");
  }
  const resolved = await searchParams;

  const search = resolved.search?.trim() ?? "";
  const billingMonth = resolved.billingMonth?.trim() ?? "ALL";
  const areaId = resolved.areaId?.trim() ?? "ALL";
  const rawStatus = resolved.status?.trim() ?? "ALL";
  const status: BillStatus | "ALL" = VALID_STATUSES.has(rawStatus)
    ? (rawStatus as BillStatus)
    : "ALL";

  const parsedPage = Number.parseInt(resolved.page ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const pageSize = normalizePageSize(
    resolved.pageSize ? Number.parseInt(resolved.pageSize, 10) : undefined
  );

  const data = await getBills(organizationId, {
    search: search || undefined,
    billingMonth: billingMonth !== "ALL" ? billingMonth : undefined,
    status,
    areaId: areaId !== "ALL" ? areaId : undefined,
    page,
    pageSize,
  });

  return (
    <BillsManager
      items={data.items}
      totalCount={data.totalCount}
      page={data.page}
      pageSize={data.pageSize}
      totalPages={data.totalPages}
      currencySymbol={data.currencySymbol}
      availableMonths={data.availableMonths}
      areas={data.areas}
      subscribers={data.subscribers}
      userRole={user.role}
      collectorName={user.name}
      initialFilters={{
        search,
        billingMonth,
        status,
        areaId,
      }}
    />
  );
}

export default function BillsPage({ searchParams }: BillsPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
          <div className="h-80 animate-pulse rounded-xl bg-slate-200" />
        </div>
      }
    >
      <BillsLoader searchParams={searchParams} />
    </Suspense>
  );
}
