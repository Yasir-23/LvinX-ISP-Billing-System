import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { PaymentMethod } from "@prisma/client";
import { PaymentsManager } from "@/components/payments/PaymentsManager";
import {
  getForceLogoutRedirectUrl,
  requireTenantAuth,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { getPayments } from "@/lib/payments";
import { normalizePageSize } from "@/lib/subscribers";

interface PaymentsPageProps {
  searchParams: Promise<{
    search?: string;
    method?: string;
    collectedById?: string;
    status?: string;
    page?: string;
    pageSize?: string;
  }>;
}

const VALID_METHODS = new Set<string>([
  "CASH",
  "BANK_TRANSFER",
  "MOBILE_WALLET",
  "CHEQUE",
]);
const VALID_STATUSES = new Set<string>(["ACTIVE", "VOIDED"]);

async function PaymentsLoader({ searchParams }: PaymentsPageProps) {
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
  const rawMethod = resolved.method?.trim() ?? "ALL";
  const method: PaymentMethod | "ALL" = VALID_METHODS.has(rawMethod)
    ? (rawMethod as PaymentMethod)
    : "ALL";
  const collectedById = resolved.collectedById?.trim() ?? "ALL";
  const rawStatus = resolved.status?.trim() ?? "ALL";
  const status: "ALL" | "ACTIVE" | "VOIDED" = VALID_STATUSES.has(rawStatus)
    ? (rawStatus as "ACTIVE" | "VOIDED")
    : "ALL";

  const parsedPage = Number.parseInt(resolved.page ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const pageSize = normalizePageSize(
    resolved.pageSize ? Number.parseInt(resolved.pageSize, 10) : undefined
  );

  const data = await getPayments(organizationId, {
    search: search || undefined,
    method,
    collectedById: collectedById !== "ALL" ? collectedById : undefined,
    status,
    page,
    pageSize,
  });

  return (
    <PaymentsManager
      items={data.items}
      totalCount={data.totalCount}
      page={data.page}
      pageSize={data.pageSize}
      totalPages={data.totalPages}
      currencySymbol={data.currencySymbol}
      collectors={data.collectors}
      payableBills={data.payableBills}
      userRole={user.role}
      collectorName={user.name}
      initialFilters={{
        search,
        method: rawMethod,
        collectedById,
        status: rawStatus,
      }}
    />
  );
}

export default function PaymentsPage({ searchParams }: PaymentsPageProps) {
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
      <PaymentsLoader searchParams={searchParams} />
    </Suspense>
  );
}
