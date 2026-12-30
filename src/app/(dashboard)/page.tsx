import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PaymentMethod } from "@prisma/client";
import { format } from "date-fns";
import {
  AlertCircle,
  Banknote,
  Calendar,
  CreditCard,
  FileText,
  Plus,
  Receipt,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getForceLogoutRedirectUrl,
  requireTenantAuth,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { getDashboardKpis } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

function formatMoney(amount: number, currencySymbol: string): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${currencySymbol} ${formatted}`;
}

function formatPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case PaymentMethod.CASH:
      return "Cash";
    case PaymentMethod.BANK_TRANSFER:
      return "Bank Transfer";
    case PaymentMethod.MOBILE_WALLET:
      return "Mobile Wallet";
    case PaymentMethod.CHEQUE:
      return "Cheque";
  }
}

async function DashboardOverview() {
  let userId: string;
  let organizationId: string;
  try {
    const ctx = await requireTenantAuth();
    userId = ctx.user.id;
    organizationId = ctx.organizationId;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect(getForceLogoutRedirectUrl(error));
    }
    redirect("/super-admin");
  }
  const kpis = await getDashboardKpis(organizationId, userId);

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Billing &amp; Recovery Overview
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600">
              <Calendar className="h-3 w-3 text-slate-400" />
              {kpis.billingMonth}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Live subscriber status, monthly billing progress, and daily cash collections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/subscribers"
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
              "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            <UserPlus className="h-4 w-4" />
            Add Subscriber
          </Link>
          <Link
            href="/bills"
            className={cn(
              buttonVariants({ variant: "default", size: "default" }),
              "bg-blue-600 text-white hover:bg-blue-700"
            )}
          >
            <Plus className="h-4 w-4" />
            Generate Monthly Bills
          </Link>
          <Link
            href="/payments"
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
              "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            <CreditCard className="h-4 w-4" />
            Record Payment
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {/* 1. Active Subscribers */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Active Subscribers
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {kpis.activeSubscribers}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {kpis.suspendedSubscribers} suspended · {kpis.disconnectedSubscribers} disconnected
          </p>
        </div>

        {/* 2. Current Month Billed */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Month Billed
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatMoney(kpis.currentMonthBilled, kpis.currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Cycle {kpis.billingMonth}
          </p>
        </div>

        {/* 3. Current Month Collected */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Month Collected
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatMoney(kpis.currentMonthCollected, kpis.currencySymbol)}
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 tabular-nums">
              {kpis.collectionRatePercent}% collected
            </span>
          </div>
        </div>

        {/* 4. Total Pending Arrears */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Pending Balance
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-rose-700 tabular-nums">
            {formatMoney(kpis.totalPendingBalance, kpis.currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Across {kpis.pendingBillsCount} unpaid / partial bills
          </p>
        </div>

        {/* 5. Today's Cash Collected */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Today&apos;s Cash
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Banknote className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatMoney(kpis.todayCashCollected, kpis.currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            You today: {formatMoney(kpis.todayUserCollected, kpis.currencySymbol)} (All today: {formatMoney(kpis.todayCollected, kpis.currencySymbol)})
          </p>
        </div>
      </div>

      {/* Recent Payments Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Recent Payments
            </h3>
            <p className="text-xs text-slate-500">
              Latest 10 verified collections and collector attributions
            </p>
          </div>
          <Link
            href="/payments"
            className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
          >
            View all payments
          </Link>
        </div>

        {kpis.recentPayments.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Receipt className="h-6 w-6" />
            </div>
            <h4 className="mt-3 text-sm font-semibold text-slate-900">
              No payments recorded yet
            </h4>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Generate monthly or manual bills and record payments to see live receipts and collector totals here.
            </p>
            <Link
              href="/bills"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "mt-4 bg-blue-600 text-white hover:bg-blue-700"
              )}
            >
              Go to Bills
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow className="border-slate-200 hover:bg-slate-50">
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Receipt #
                  </TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Date / Time
                  </TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Subscriber
                  </TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Method
                  </TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Collected By
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Amount
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {kpis.recentPayments.map((payment) => (
                  <TableRow
                    key={payment.id}
                    className="border-slate-100 transition-colors hover:bg-slate-50/80"
                  >
                    <TableCell className="px-4 py-3 font-mono text-xs font-medium text-slate-900">
                      {payment.receiptNumber}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {format(new Date(payment.paidAt), "dd MMM yyyy, hh:mm a")}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <p className="text-sm font-medium text-slate-900">
                        {payment.subscriberName}
                      </p>
                      {payment.subscriberPppoe && (
                        <p className="font-mono text-xs text-slate-500">
                          {payment.subscriberPppoe}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-xs text-slate-700">
                      <span>{formatPaymentMethodLabel(payment.paymentMethod)}</span>
                      {payment.referenceNumber && (
                        <span className="ml-1.5 font-mono text-slate-400">
                          ({payment.referenceNumber})
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700">
                          {payment.collectedByName.trim().charAt(0).toUpperCase()}
                        </span>
                        {payment.collectedByName}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatMoney(payment.amount, kpis.currencySymbol)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}

function DashboardLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="h-7 w-64 animate-pulse rounded bg-slate-200" />
        <div className="h-9 w-72 animate-pulse rounded bg-slate-200" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function DashboardHomePage() {
  return (
    <Suspense fallback={<DashboardLoadingSkeleton />}>
      <DashboardOverview />
    </Suspense>
  );
}
