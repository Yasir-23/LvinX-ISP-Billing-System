import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PaymentMethod, Role } from "@prisma/client";
import { format } from "date-fns";
import {
  ReportsManager,
  type ReportTabKey,
} from "@/components/reports/ReportsManager";
import {
  getForceLogoutRedirectUrl,
  requireTenantAuth,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import {
  getCollectionReport,
  getDefaultersReport,
  getMonthlyBillingSummary,
  getReportFilterOptions,
} from "@/lib/reports";

interface ReportsPageProps {
  searchParams: Promise<{
    tab?: string;
    startDate?: string;
    endDate?: string;
    collectedById?: string;
    method?: string;
    areaId?: string;
    minBalance?: string;
    billingMonth?: string;
  }>;
}

const VALID_TABS = new Set<ReportTabKey>([
  "collections",
  "defaulters",
  "monthly",
]);
const VALID_METHODS = new Set<string>([
  "CASH",
  "BANK_TRANSFER",
  "MOBILE_WALLET",
  "CHEQUE",
]);

async function ReportsLoader({ searchParams }: ReportsPageProps) {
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

  const activeTab: ReportTabKey =
    resolved.tab && VALID_TABS.has(resolved.tab as ReportTabKey)
      ? (resolved.tab as ReportTabKey)
      : "collections";

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const currentMonthStr = format(new Date(), "yyyy-MM");

  const startDate = resolved.startDate?.trim() || todayStr;
  const endDate = resolved.endDate?.trim() || startDate;
  const rawMethod = resolved.method?.trim() ?? "ALL";
  const method: PaymentMethod | "ALL" = VALID_METHODS.has(rawMethod)
    ? (rawMethod as PaymentMethod)
    : "ALL";

  const requestedCollector = resolved.collectedById?.trim() ?? "ALL";
  // Cashiers view only their own collections
  const collectedById =
    user.role === Role.CASHIER
      ? user.id
      : requestedCollector !== "ALL"
        ? requestedCollector
        : undefined;

  const areaId = resolved.areaId?.trim() ?? "ALL";
  const minBalanceRaw = resolved.minBalance?.trim() ?? "";
  const parsedMinBalance = minBalanceRaw ? Number.parseFloat(minBalanceRaw) : 0;
  const billingMonth = resolved.billingMonth?.trim() || currentMonthStr;

  const [filterOptions, collectionReport, defaultersReport, monthlySummary] =
    await Promise.all([
      getReportFilterOptions(organizationId),
      getCollectionReport(organizationId, {
        startDate,
        endDate,
        collectedById,
        method,
      }),
      getDefaultersReport(organizationId, {
        areaId: areaId !== "ALL" ? areaId : undefined,
        minBalance: Number.isFinite(parsedMinBalance) ? parsedMinBalance : 0,
      }),
      getMonthlyBillingSummary(organizationId, { billingMonth }),
    ]);

  return (
    <ReportsManager
      activeTab={activeTab}
      userRole={user.role}
      userId={user.id}
      filterOptions={filterOptions}
      collectionReport={collectionReport}
      defaultersReport={defaultersReport}
      monthlySummary={monthlySummary}
      initialFilters={{
        startDate: collectionReport.startDate,
        endDate: collectionReport.endDate,
        collectedById:
          user.role === Role.CASHIER ? user.id : requestedCollector,
        method: rawMethod,
        areaId,
        minBalance: minBalanceRaw,
        billingMonth: monthlySummary.billingMonth,
      }}
    />
  );
}

export default function ReportsPage({ searchParams }: ReportsPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-12 w-80 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-80 animate-pulse rounded-xl bg-slate-200" />
        </div>
      }
    >
      <ReportsLoader searchParams={searchParams} />
    </Suspense>
  );
}
