"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import { format } from "date-fns";
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
} from "lucide-react";
import { PaymentMethodBadge } from "@/components/payments/PaymentMethodBadge";
import { RecordPaymentDialog } from "@/components/payments/RecordPaymentDialog";
import { VoidPaymentDialog } from "@/components/payments/VoidPaymentDialog";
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
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  PayableBillOption,
  PaymentListItem,
  SelectOptionItem,
} from "@/types";

interface PaymentsManagerProps {
  items: PaymentListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  currencySymbol: string;
  collectors: SelectOptionItem[];
  payableBills: PayableBillOption[];
  userRole: Role;
  collectorName: string;
  initialFilters: {
    search: string;
    method: string;
    collectedById: string;
    status: string;
  };
}

const METHOD_FILTER_ITEMS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "All Methods" },
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "MOBILE_WALLET", label: "Mobile Wallet" },
  { value: "CHEQUE", label: "Cheque" },
];

const STATUS_FILTER_ITEMS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "All Statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "VOIDED", label: "Voided" },
];

const PAGE_SIZE_ITEMS: Array<{ value: string; label: string }> = [
  { value: "25", label: "25" },
  { value: "50", label: "50" },
  { value: "100", label: "100" },
];

export function PaymentsManager({
  items,
  totalCount,
  page,
  pageSize,
  totalPages,
  currencySymbol,
  collectors,
  payableBills,
  userRole,
  collectorName,
  initialFilters,
}: PaymentsManagerProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [searchValue, setSearchValue] = useState(initialFilters.search);
  const [recordDialogOpen, setRecordDialogOpen] = useState(false);
  const [voidTargetPayment, setVoidTargetPayment] =
    useState<PaymentListItem | null>(null);

  const isFirstRender = useRef(true);

  const collectorFilterItems = useMemo(
    () => [
      { value: "ALL", label: "All Collectors" },
      ...collectors.map((c) => ({
        value: c.id,
        label: c.isActive === false ? `${c.name} (Inactive)` : c.name,
      })),
    ],
    [collectors]
  );

  const methodLabelMap = useMemo(
    () => new Map(METHOD_FILTER_ITEMS.map((o) => [o.value, o.label])),
    []
  );
  const collectorLabelMap = useMemo(
    () => new Map(collectorFilterItems.map((o) => [o.value, o.label])),
    [collectorFilterItems]
  );
  const statusLabelMap = useMemo(
    () => new Map(STATUS_FILTER_ITEMS.map((o) => [o.value, o.label])),
    []
  );

  const selectedMethod = initialFilters.method || "ALL";
  const selectedCollector = initialFilters.collectedById || "ALL";
  const selectedStatus = initialFilters.status || "ALL";

  const navigateWithParams = (overrides: {
    search?: string;
    method?: string;
    collectedById?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const params = new URLSearchParams();

    const nextSearch =
      overrides.search !== undefined ? overrides.search : searchValue;
    const nextMethod =
      overrides.method !== undefined ? overrides.method : selectedMethod;
    const nextCollector =
      overrides.collectedById !== undefined
        ? overrides.collectedById
        : selectedCollector;
    const nextStatus =
      overrides.status !== undefined ? overrides.status : selectedStatus;
    const nextPage = overrides.page !== undefined ? overrides.page : page;
    const nextPageSize =
      overrides.pageSize !== undefined ? overrides.pageSize : pageSize;

    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    if (nextMethod && nextMethod !== "ALL") params.set("method", nextMethod);
    if (nextCollector && nextCollector !== "ALL") {
      params.set("collectedById", nextCollector);
    }
    if (nextStatus && nextStatus !== "ALL") params.set("status", nextStatus);
    if (nextPage > 1) params.set("page", String(nextPage));
    if (nextPageSize !== 25) params.set("pageSize", String(nextPageSize));

    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const timer = setTimeout(() => {
      if (searchValue !== initialFilters.search) {
        navigateWithParams({ search: searchValue, page: 1 });
      }
    }, 300);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue]);

  const handleResetFilters = () => {
    setSearchValue("");
    router.push(pathname);
  };

  const hasActiveFilters =
    Boolean(searchValue.trim()) ||
    selectedMethod !== "ALL" ||
    selectedCollector !== "ALL" ||
    selectedStatus !== "ALL";

  const startRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRow = Math.min(totalCount, page * pageSize);
  const isAdmin = userRole === "ADMIN";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Payments &amp; Receipts
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Record subscriber payments, issue printable receipts, and track
            collector cash handover.
          </p>
        </div>

        <Button onClick={() => setRecordDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Record Payment
        </Button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
            <label
              htmlFor="payments-search"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="payments-search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    navigateWithParams({ search: searchValue, page: 1 });
                  }
                }}
                placeholder="Receipt #, bill #, customer, phone, or PPPoE..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">
              Method
            </span>
            <Select
              value={selectedMethod}
              onValueChange={(value) =>
                navigateWithParams({ method: value ?? "ALL", page: 1 })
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

          <div className="md:col-span-3">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">
              Collector
            </span>
            <Select
              value={selectedCollector}
              onValueChange={(value) =>
                navigateWithParams({
                  collectedById: value ?? "ALL",
                  page: 1,
                })
              }
              items={collectorFilterItems}
            >
              <SelectTrigger aria-label="Collector" className="w-full">
                <SelectValue placeholder="All Collectors">
                  {collectorLabelMap.get(selectedCollector) ?? "All Collectors"}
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

          <div className="md:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">
              Status
            </span>
            <Select
              value={selectedStatus}
              onValueChange={(value) =>
                navigateWithParams({ status: value ?? "ALL", page: 1 })
              }
              items={STATUS_FILTER_ITEMS}
            >
              <SelectTrigger aria-label="Status" className="w-full">
                <SelectValue placeholder="All Statuses">
                  {statusLabelMap.get(selectedStatus) ?? "All Statuses"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {STATUS_FILTER_ITEMS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="md:col-span-1">
            <Button
              type="button"
              variant="outline"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              className="w-full"
              title="Reset filters"
            >
              <RotateCcw className="h-4 w-4 md:mr-0" />
              <span className="ml-2 md:hidden">Reset</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-3 rounded-full bg-slate-100 p-3 text-slate-400">
              <Receipt className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              No payments found
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {hasActiveFilters
                ? "No payments match your current filters. Try adjusting or resetting your filters."
                : "Record a payment against an unpaid or partial bill to generate receipts and track collector totals."}
            </p>
            {!hasActiveFilters && (
              <Button
                className="mt-4"
                onClick={() => setRecordDialogOpen(true)}
              >
                <CreditCard className="mr-2 h-4 w-4" />
                Record Payment
              </Button>
            )}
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
                  <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Amount
                  </TableHead>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Method
                  </TableHead>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Collected By
                  </TableHead>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Status
                  </TableHead>
                  <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((payment) => (
                  <TableRow key={payment.id} className="hover:bg-slate-50/70">
                    <TableCell className="align-top font-mono text-xs font-semibold text-slate-900">
                      {payment.receiptNumber}
                    </TableCell>

                    <TableCell className="align-top text-xs text-slate-600 tabular-nums">
                      {format(
                        new Date(payment.paidAt),
                        "dd MMM yyyy, hh:mm a"
                      )}
                    </TableCell>

                    <TableCell className="align-top">
                      <Link
                        href={`/subscribers/${payment.subscriberId}`}
                        className="font-medium text-slate-900 hover:text-blue-600 hover:underline"
                      >
                        {payment.subscriberName}
                      </Link>
                      <div className="text-xs text-slate-500">
                        {payment.subscriberPhone} · {payment.areaName}
                      </div>
                    </TableCell>

                    <TableCell className="align-top">
                      <div className="font-mono text-xs font-medium text-slate-800">
                        {payment.billNumber}
                      </div>
                      <div className="max-w-[180px] truncate text-[11px] text-slate-500">
                        {payment.billDescription}
                      </div>
                    </TableCell>

                    <TableCell className="text-right align-top font-semibold text-slate-900 tabular-nums">
                      <span className={payment.isVoided ? "line-through text-slate-400" : ""}>
                        {formatCurrency(payment.amount, currencySymbol)}
                      </span>
                    </TableCell>

                    <TableCell className="align-top">
                      <PaymentMethodBadge method={payment.paymentMethod} />
                      {payment.referenceNumber && (
                        <div className="mt-1 font-mono text-[11px] text-slate-500">
                          Ref: {payment.referenceNumber}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="align-top">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700">
                          {payment.collectedByName
                            .trim()
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                        {payment.collectedByName}
                      </span>
                    </TableCell>

                    <TableCell className="align-top">
                      {payment.isVoided ? (
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 line-through">
                          Voided
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          Active
                        </span>
                      )}
                    </TableCell>

                    <TableCell className="text-right align-top">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/receipts/${payment.id}/print`}
                          className={cn(
                            buttonVariants({ variant: "ghost", size: "sm" }),
                            "inline-flex items-center gap-1"
                          )}
                          title="Print receipt"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Receipt
                        </Link>

                        {isAdmin && !payment.isVoided && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setVoidTargetPayment(payment)}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            title="Void payment"
                          >
                            <Ban className="mr-1 h-3.5 w-3.5" />
                            Void
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <div className="tabular-nums">
            Showing <span className="font-semibold">{startRow}</span>–
            <span className="font-semibold">{endRow}</span> of{" "}
            <span className="font-semibold">{totalCount}</span> payments
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span>Rows per page</span>
              <Select
                value={String(pageSize)}
                onValueChange={(value) =>
                  navigateWithParams({
                    pageSize: Number(value ?? 25),
                    page: 1,
                  })
                }
                items={PAGE_SIZE_ITEMS}
              >
                <SelectTrigger aria-label="Rows per page" className="h-8 w-20">
                  <SelectValue placeholder="25">{String(pageSize)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZE_ITEMS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => navigateWithParams({ page: page - 1 })}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="px-2 font-medium tabular-nums">
                Page {page} of {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => navigateWithParams({ page: page + 1 })}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <RecordPaymentDialog
        open={recordDialogOpen}
        onOpenChange={setRecordDialogOpen}
        payableBills={payableBills}
        currencySymbol={currencySymbol}
        collectorName={collectorName}
      />

      <VoidPaymentDialog
        payment={voidTargetPayment}
        open={Boolean(voidTargetPayment)}
        onOpenChange={(open) => {
          if (!open) setVoidTargetPayment(null);
        }}
        currencySymbol={currencySymbol}
      />
    </div>
  );
}
