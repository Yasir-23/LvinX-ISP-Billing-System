"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import { format, parse } from "date-fns";
import {
  AlertCircle,
  BarChart3,
  CreditCard,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Users,
  Wallet,
} from "lucide-react";
import {
  formatPaymentMethodLabel,
  PaymentMethodBadge,
} from "@/components/payments/PaymentMethodBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  CollectionReportResult,
  DefaultersReportResult,
  MonthlyBillingSummaryResult,
  ReportFilterOptions,
} from "@/types";

export type ReportTabKey = "collections" | "defaulters" | "monthly";

interface ReportsManagerProps {
  activeTab: ReportTabKey;
  userRole: Role;
  userId: string;
  filterOptions: ReportFilterOptions;
  collectionReport: CollectionReportResult;
  defaultersReport: DefaultersReportResult;
  monthlySummary: MonthlyBillingSummaryResult;
  initialFilters: {
    startDate: string;
    endDate: string;
    collectedById: string;
    method: string;
    areaId: string;
    minBalance: string;
    billingMonth: string;
  };
}

const METHOD_FILTER_ITEMS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "All Methods" },
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "MOBILE_WALLET", label: "Mobile Wallet" },
  { value: "CHEQUE", label: "Cheque" },
];

function formatMonthDisplay(month: string): string {
  try {
    return format(parse(month, "yyyy-MM", new Date()), "MMM yyyy");
  } catch {
    return month;
  }
}

export function ReportsManager({
  activeTab: initialTab,
  userRole,
  userId,
  filterOptions,
  collectionReport,
  defaultersReport,
  monthlySummary,
  initialFilters,
}: ReportsManagerProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [tab, setTab] = useState<ReportTabKey>(initialTab);
  const [startDateInput, setStartDateInput] = useState(
    initialFilters.startDate
  );
  const [endDateInput, setEndDateInput] = useState(initialFilters.endDate);
  const [minBalanceInput, setMinBalanceInput] = useState(
    initialFilters.minBalance
  );

  const { currencySymbol, areas, collectors, availableMonths } = filterOptions;
  const isAdmin = userRole === "ADMIN";

  const collectorFilterItems = useMemo(() => {
    if (!isAdmin) {
      const self = collectors.find((c) => c.id === userId);
      return [
        {
          value: userId,
          label: self ? self.name : "My Collections",
        },
      ];
    }
    return [
      { value: "ALL", label: "All Collectors" },
      ...collectors.map((c) => ({
        value: c.id,
        label: c.isActive === false ? `${c.name} (Inactive)` : c.name,
      })),
    ];
  }, [collectors, isAdmin, userId]);

  const areaFilterItems = useMemo(
    () => [
      { value: "ALL", label: "All Areas" },
      ...areas.map((a) => ({
        value: a.id,
        label: a.isActive === false ? `${a.name} (Inactive)` : a.name,
      })),
    ],
    [areas]
  );

  const monthFilterItems = useMemo(
    () =>
      availableMonths.map((month) => ({
        value: month,
        label: formatMonthDisplay(month),
      })),
    [availableMonths]
  );

  const methodLabelMap = useMemo(
    () => new Map(METHOD_FILTER_ITEMS.map((o) => [o.value, o.label])),
    []
  );
  const collectorLabelMap = useMemo(
    () => new Map(collectorFilterItems.map((o) => [o.value, o.label])),
    [collectorFilterItems]
  );
  const areaLabelMap = useMemo(
    () => new Map(areaFilterItems.map((o) => [o.value, o.label])),
    [areaFilterItems]
  );
  const monthLabelMap = useMemo(
    () => new Map(monthFilterItems.map((o) => [o.value, o.label])),
    [monthFilterItems]
  );

  const selectedCollector = isAdmin
    ? initialFilters.collectedById || "ALL"
    : userId;
  const selectedMethod = initialFilters.method || "ALL";
  const selectedArea = initialFilters.areaId || "ALL";
  const selectedMonth =
    initialFilters.billingMonth || monthlySummary.billingMonth;

  const navigateWithParams = (overrides: {
    tab?: ReportTabKey;
    startDate?: string;
    endDate?: string;
    collectedById?: string;
    method?: string;
    areaId?: string;
    minBalance?: string;
    billingMonth?: string;
  }) => {
    const params = new URLSearchParams();
    const nextTab = overrides.tab ?? tab;
    const nextStart = overrides.startDate ?? startDateInput;
    const nextEnd = overrides.endDate ?? endDateInput;
    const nextCollector = isAdmin
      ? (overrides.collectedById ?? selectedCollector)
      : userId;
    const nextMethod = overrides.method ?? selectedMethod;
    const nextArea = overrides.areaId ?? selectedArea;
    const nextMin = overrides.minBalance ?? minBalanceInput;
    const nextMonth = overrides.billingMonth ?? selectedMonth;

    params.set("tab", nextTab);
    if (nextStart) params.set("startDate", nextStart);
    if (nextEnd) params.set("endDate", nextEnd);
    if (isAdmin && nextCollector && nextCollector !== "ALL") {
      params.set("collectedById", nextCollector);
    }
    if (nextMethod && nextMethod !== "ALL") params.set("method", nextMethod);
    if (nextArea && nextArea !== "ALL") params.set("areaId", nextArea);
    if (nextMin.trim() && Number(nextMin) > 0) {
      params.set("minBalance", nextMin.trim());
    }
    if (nextMonth) params.set("billingMonth", nextMonth);

    router.push(`${pathname}?${params.toString()}`);
  };

  const collectionsExportHref = useMemo(() => {
    const params = new URLSearchParams({
      type: "collections",
      startDate: collectionReport.startDate,
      endDate: collectionReport.endDate,
    });
    if (isAdmin && selectedCollector !== "ALL") {
      params.set("collectedById", selectedCollector);
    }
    if (selectedMethod !== "ALL") {
      params.set("method", selectedMethod);
    }
    return `/api/reports/export?${params.toString()}`;
  }, [
    collectionReport.endDate,
    collectionReport.startDate,
    isAdmin,
    selectedCollector,
    selectedMethod,
  ]);

  const defaultersExportHref = useMemo(() => {
    const params = new URLSearchParams({ type: "defaulters" });
    if (selectedArea !== "ALL") {
      params.set("areaId", selectedArea);
    }
    if (minBalanceInput.trim() && Number(minBalanceInput) > 0) {
      params.set("minBalance", minBalanceInput.trim());
    }
    return `/api/reports/export?${params.toString()}`;
  }, [minBalanceInput, selectedArea]);

  const monthlyExportHref = useMemo(() => {
    const params = new URLSearchParams({
      type: "monthly",
      billingMonth: monthlySummary.billingMonth,
    });
    return `/api/reports/export?${params.toString()}`;
  }, [monthlySummary.billingMonth]);

  const cashTotal = collectionReport.collectorBreakdown.reduce(
    (sum, c) => sum + c.cashAmount,
    0
  );
  const nonCashTotal = collectionReport.collectorBreakdown.reduce(
    (sum, c) => sum + c.nonCashAmount,
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Financial Reports &amp; Exports
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Monitor daily cash handover, track overdue subscriber balances, and
          export clean CSV reports.
        </p>
      </div>

      <Tabs
        value={tab}
        onValueChange={(nextValue) => {
          const nextTab = (nextValue as ReportTabKey) ?? "collections";
          setTab(nextTab);
          navigateWithParams({ tab: nextTab });
        }}
        className="space-y-6"
      >
        <TabsList className="bg-slate-100 p-1">
          <TabsTrigger value="collections">Collections</TabsTrigger>
          <TabsTrigger value="defaulters">Defaulters / Pending</TabsTrigger>
          <TabsTrigger value="monthly">Monthly Summary</TabsTrigger>
        </TabsList>

        {/* TAB 1: COLLECTIONS REPORT */}
        <TabsContent value="collections" className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <div className="md:col-span-2">
                <label
                  htmlFor="report-start-date"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  Start Date
                </label>
                <Input
                  id="report-start-date"
                  type="date"
                  value={startDateInput}
                  onChange={(e) => {
                    setStartDateInput(e.target.value);
                    navigateWithParams({
                      tab: "collections",
                      startDate: e.target.value,
                    });
                  }}
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="report-end-date"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  End Date
                </label>
                <Input
                  id="report-end-date"
                  type="date"
                  value={endDateInput}
                  onChange={(e) => {
                    setEndDateInput(e.target.value);
                    navigateWithParams({
                      tab: "collections",
                      endDate: e.target.value,
                    });
                  }}
                />
              </div>

              <div className="md:col-span-3">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">
                  Collector
                </span>
                <Select
                  value={selectedCollector}
                  onValueChange={(value) =>
                    navigateWithParams({
                      tab: "collections",
                      collectedById: value ?? "ALL",
                    })
                  }
                  items={collectorFilterItems}
                  disabled={!isAdmin}
                >
                  <SelectTrigger aria-label="Collector" className="w-full">
                    <SelectValue placeholder="All Collectors">
                      {collectorLabelMap.get(selectedCollector) ??
                        "All Collectors"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {collectorFilterItems.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-3">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">
                  Method
                </span>
                <Select
                  value={selectedMethod}
                  onValueChange={(value) =>
                    navigateWithParams({
                      tab: "collections",
                      method: value ?? "ALL",
                    })
                  }
                  items={METHOD_FILTER_ITEMS}
                >
                  <SelectTrigger aria-label="Method" className="w-full">
                    <SelectValue placeholder="All Methods">
                      {methodLabelMap.get(selectedMethod) ?? "All Methods"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {METHOD_FILTER_ITEMS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 md:col-span-2 md:justify-end">
                <a
                  href={collectionsExportHref}
                  download
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "inline-flex w-full items-center justify-center gap-1.5 md:w-auto"
                  )}
                >
                  <Download className="h-4 w-4" />
                  Export CSV
                </a>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Total Collected
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(
                  collectionReport.totalCollected,
                  currencySymbol
                )}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Payment Count
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                  <CreditCard className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
                {collectionReport.paymentCount}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <span className="text-sm font-medium text-slate-500">
                Cash in Hand
              </span>
              <p className="mt-3 text-2xl font-bold text-emerald-700 tabular-nums">
                {formatCurrency(cashTotal, currencySymbol)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <span className="text-sm font-medium text-slate-500">
                Bank / Wallet / Cheque
              </span>
              <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(nonCashTotal, currencySymbol)}
              </p>
            </div>
          </div>

          {collectionReport.collectorBreakdown.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {collectionReport.collectorBreakdown.map((collector) => (
                <div
                  key={collector.collectorId}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      {collector.collectorName}
                      {!collector.isActive && " (Inactive)"}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                      {collector.count} tx
                    </span>
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-slate-600 tabular-nums">
                    <div className="flex justify-between">
                      <span>Cash in Hand</span>
                      <span className="font-semibold text-emerald-700">
                        {formatCurrency(collector.cashAmount, currencySymbol)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Bank / Wallet / Cheque</span>
                      <span className="font-medium text-slate-800">
                        {formatCurrency(
                          collector.nonCashAmount,
                          currencySymbol
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-100 pt-1 text-sm font-bold text-slate-900">
                      <span>Total Collected</span>
                      <span>
                        {formatCurrency(collector.totalAmount, currencySymbol)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {collectionReport.methodBreakdown.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
              <span className="font-semibold text-slate-500 uppercase">
                By Method:
              </span>
              {collectionReport.methodBreakdown.map((m) => (
                <span
                  key={m.method}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700 tabular-nums"
                >
                  <span>{formatPaymentMethodLabel(m.method)}</span>
                  <span className="text-slate-400">({m.count})</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(m.totalAmount, currencySymbol)}
                  </span>
                </span>
              ))}
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {collectionReport.items.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                No active payments recorded for the selected date range and
                filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Receipt #
                      </TableHead>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Date / Time
                      </TableHead>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Customer
                      </TableHead>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Bill #
                      </TableHead>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Method
                      </TableHead>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Collected By
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Amount
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {collectionReport.items.map((item) => (
                      <TableRow key={item.id} className="hover:bg-slate-50/70">
                        <TableCell className="font-mono text-xs font-semibold">
                          <Link
                            href={`/receipts/${item.id}/print`}
                            className="text-blue-600 hover:underline"
                          >
                            {item.receiptNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 tabular-nums">
                          {format(
                            new Date(item.paidAt),
                            "dd MMM yyyy, hh:mm a"
                          )}
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/subscribers/${item.subscriberId}`}
                            className="font-medium text-slate-900 hover:text-blue-600 hover:underline"
                          >
                            {item.subscriberName}
                          </Link>
                          <div className="text-xs text-slate-500">
                            {item.subscriberPhone} · {item.areaName}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-700">
                          {item.billNumber}
                        </TableCell>
                        <TableCell>
                          <PaymentMethodBadge method={item.paymentMethod} />
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">
                          {item.collectedByName}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(item.amount, currencySymbol)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </TabsContent>

        {/* TAB 2: DEFAULTERS / PENDING REPORT */}
        <TabsContent value="defaulters" className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <div className="md:col-span-4">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">
                  Area
                </span>
                <Select
                  value={selectedArea}
                  onValueChange={(value) =>
                    navigateWithParams({
                      tab: "defaulters",
                      areaId: value ?? "ALL",
                    })
                  }
                  items={areaFilterItems}
                >
                  <SelectTrigger aria-label="Area" className="w-full">
                    <SelectValue placeholder="All Areas">
                      {areaLabelMap.get(selectedArea) ?? "All Areas"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {areaFilterItems.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="report-min-balance"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  Minimum Balance ({currencySymbol})
                </label>
                <Input
                  id="report-min-balance"
                  type="number"
                  min="0"
                  step="100"
                  placeholder="0"
                  value={minBalanceInput}
                  onChange={(e) => setMinBalanceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      navigateWithParams({
                        tab: "defaulters",
                        minBalance: minBalanceInput,
                      });
                    }
                  }}
                />
              </div>

              <div className="flex items-center gap-2 md:col-span-5 md:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    navigateWithParams({
                      tab: "defaulters",
                      minBalance: minBalanceInput,
                    })
                  }
                >
                  Apply Filter
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setMinBalanceInput("");
                    navigateWithParams({
                      tab: "defaulters",
                      areaId: "ALL",
                      minBalance: "",
                    });
                  }}
                  title="Reset defaulters filters"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
                <a
                  href={defaultersExportHref}
                  download
                  className={cn(
                    buttonVariants({ variant: "default" }),
                    "inline-flex items-center gap-1.5"
                  )}
                >
                  <Download className="h-4 w-4" />
                  Export CSV
                </a>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Total Pending Arrears
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                  <AlertCircle className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-rose-700 tabular-nums">
                {formatCurrency(
                  defaultersReport.totalPendingSum,
                  currencySymbol
                )}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Subscribers with Pending Balance
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
                {defaultersReport.defaultersCount}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {defaultersReport.items.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                No subscribers have pending unpaid balances matching these
                filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Customer
                      </TableHead>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Phone &amp; PPPoE
                      </TableHead>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Area
                      </TableHead>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Package
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Unpaid Bills
                      </TableHead>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Oldest Due
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Total Pending
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {defaultersReport.items.map((item) => (
                      <TableRow
                        key={item.subscriberId}
                        className="hover:bg-slate-50/70"
                      >
                        <TableCell>
                          <Link
                            href={`/subscribers/${item.subscriberId}`}
                            className="font-medium text-slate-900 hover:text-blue-600 hover:underline"
                          >
                            {item.fullName}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs text-slate-700">
                            {item.phone}
                          </div>
                          {item.pppoeUsername && (
                            <div className="font-mono text-xs text-slate-500">
                              {item.pppoeUsername}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">
                          {item.areaName}
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">
                          {item.packageName}
                        </TableCell>
                        <TableCell className="text-right text-sm font-medium text-slate-800 tabular-nums">
                          {item.unpaidBillsCount}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 tabular-nums">
                          {format(new Date(item.oldestDueDate), "dd MMM yyyy")}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-rose-700 tabular-nums">
                          {formatCurrency(item.totalPending, currencySymbol)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </TabsContent>

        {/* TAB 3: MONTHLY BILLING SUMMARY */}
        <TabsContent value="monthly" className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full sm:w-64">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">
                  Billing Month
                </span>
                <Select
                  value={selectedMonth}
                  onValueChange={(value) =>
                    navigateWithParams({
                      tab: "monthly",
                      billingMonth: value ?? monthlySummary.billingMonth,
                    })
                  }
                  items={monthFilterItems}
                >
                  <SelectTrigger aria-label="Billing Month" className="w-full">
                    <SelectValue placeholder="Select month">
                      {monthLabelMap.get(selectedMonth) ??
                        formatMonthDisplay(selectedMonth)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {monthFilterItems.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <a
                href={monthlyExportHref}
                download
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "inline-flex items-center gap-1.5"
                )}
              >
                <Download className="h-4 w-4" />
                Export CSV
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Total Billed
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                  <FileSpreadsheet className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(monthlySummary.totalBilled, currencySymbol)}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {monthlySummary.billsCount} active bills
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <span className="text-sm font-medium text-slate-500">
                Total Collected
              </span>
              <p className="mt-3 text-2xl font-bold text-emerald-700 tabular-nums">
                {formatCurrency(monthlySummary.totalCollected, currencySymbol)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <span className="text-sm font-medium text-slate-500">
                Total Pending
              </span>
              <p className="mt-3 text-2xl font-bold text-rose-700 tabular-nums">
                {formatCurrency(monthlySummary.totalPending, currencySymbol)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Collection Rate
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <BarChart3 className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
                {monthlySummary.collectionRatePercent.toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {monthlySummary.areaBreakdown.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                No non-voided bills found for{" "}
                {formatMonthDisplay(monthlySummary.billingMonth)}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Area
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Bills
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Total Billed
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Total Collected
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Total Pending
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Rate %
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {monthlySummary.areaBreakdown.map((area) => (
                      <TableRow
                        key={area.areaId}
                        className="hover:bg-slate-50/70"
                      >
                        <TableCell className="font-medium text-slate-900">
                          {area.areaName}
                          {!area.isActive && " (Inactive)"}
                        </TableCell>
                        <TableCell className="text-right text-sm text-slate-700 tabular-nums">
                          {area.billsCount}
                        </TableCell>
                        <TableCell className="text-right font-medium text-slate-900 tabular-nums">
                          {formatCurrency(area.totalBilled, currencySymbol)}
                        </TableCell>
                        <TableCell className="text-right text-emerald-700 tabular-nums">
                          {formatCurrency(area.totalCollected, currencySymbol)}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-rose-700 tabular-nums">
                          {formatCurrency(area.totalPending, currencySymbol)}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-slate-900 tabular-nums">
                          {area.collectionRatePercent.toFixed(1)}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
