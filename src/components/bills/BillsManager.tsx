"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import { format, parse } from "date-fns";
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  FileText,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { BillDetailsDialog } from "@/components/bills/BillDetailsDialog";
import { BillStatusBadge } from "@/components/bills/BillStatusBadge";
import { BulkGenerateBillsDialog } from "@/components/bills/BulkGenerateBillsDialog";
import { CreateAdHocBillDialog } from "@/components/bills/CreateAdHocBillDialog";
import { VoidBillDialog } from "@/components/bills/VoidBillDialog";
import { RecordPaymentDialog } from "@/components/payments/RecordPaymentDialog";
import { Button } from "@/components/ui/button";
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
import type {
  BillListItem,
  PayableBillOption,
  SelectOptionItem,
} from "@/types";

interface BillsManagerProps {
  items: BillListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  currencySymbol: string;
  availableMonths: string[];
  areas: SelectOptionItem[];
  subscribers: SelectOptionItem[];
  userRole: Role;
  collectorName?: string;
  initialFilters: {
    search: string;
    billingMonth: string;
    status: string;
    areaId: string;
  };
}

const STATUS_FILTER_ITEMS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "All Statuses" },
  { value: "UNPAID", label: "UNPAID" },
  { value: "PARTIAL", label: "PARTIAL" },
  { value: "PAID", label: "PAID" },
  { value: "VOID", label: "VOID" },
];

const PAGE_SIZE_ITEMS: Array<{ value: string; label: string }> = [
  { value: "25", label: "25" },
  { value: "50", label: "50" },
  { value: "100", label: "100" },
];

function formatMonthDisplay(month: string | null): string {
  if (!month) return "One-time";
  try {
    return format(parse(month, "yyyy-MM", new Date()), "MMM yyyy");
  } catch {
    return month;
  }
}

export function BillsManager({
  items,
  totalCount,
  page,
  pageSize,
  totalPages,
  currencySymbol,
  availableMonths,
  areas,
  subscribers,
  userRole,
  collectorName,
  initialFilters,
}: BillsManagerProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [searchValue, setSearchValue] = useState(initialFilters.search);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [adHocDialogOpen, setAdHocDialogOpen] = useState(false);
  const [detailsBill, setDetailsBill] = useState<BillListItem | null>(null);
  const [voidTargetBill, setVoidTargetBill] = useState<BillListItem | null>(
    null
  );
  const [payTargetBill, setPayTargetBill] = useState<BillListItem | null>(null);

  const preselectedPayableBill: PayableBillOption | null = payTargetBill
    ? {
        id: payTargetBill.id,
        billNumber: payTargetBill.billNumber,
        subscriberId: payTargetBill.subscriberId,
        subscriberName: payTargetBill.subscriberName,
        subscriberPhone: payTargetBill.subscriberPhone,
        subscriberPppoe: payTargetBill.subscriberPppoe,
        billingMonth: payTargetBill.billingMonth,
        description: payTargetBill.description,
        totalAmount: payTargetBill.totalAmount,
        paidAmount: payTargetBill.paidAmount,
        remainingBalance: payTargetBill.remainingBalance,
        status:
          payTargetBill.status === "PARTIAL" ? "PARTIAL" : "UNPAID",
      }
    : null;

  const isFirstRender = useRef(true);

  const monthFilterItems = useMemo(
    () => [
      { value: "ALL", label: "All Months" },
      ...availableMonths.map((month) => ({
        value: month,
        label: formatMonthDisplay(month),
      })),
    ],
    [availableMonths]
  );

  const areaFilterItems = useMemo(
    () => [
      { value: "ALL", label: "All Areas" },
      ...areas.map((area) => ({
        value: area.id,
        label: area.isActive === false ? `${area.name} (Inactive)` : area.name,
      })),
    ],
    [areas]
  );

  const monthLabelMap = useMemo(
    () => new Map(monthFilterItems.map((o) => [o.value, o.label])),
    [monthFilterItems]
  );
  const areaLabelMap = useMemo(
    () => new Map(areaFilterItems.map((o) => [o.value, o.label])),
    [areaFilterItems]
  );
  const statusLabelMap = useMemo(
    () => new Map(STATUS_FILTER_ITEMS.map((o) => [o.value, o.label])),
    []
  );

  const selectedMonth = initialFilters.billingMonth || "ALL";
  const selectedArea = initialFilters.areaId || "ALL";
  const selectedStatus = initialFilters.status || "ALL";

  const navigateWithParams = (overrides: {
    search?: string;
    billingMonth?: string;
    areaId?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const params = new URLSearchParams();

    const nextSearch =
      overrides.search !== undefined ? overrides.search : searchValue;
    const nextMonth =
      overrides.billingMonth !== undefined
        ? overrides.billingMonth
        : selectedMonth;
    const nextArea =
      overrides.areaId !== undefined ? overrides.areaId : selectedArea;
    const nextStatus =
      overrides.status !== undefined ? overrides.status : selectedStatus;
    const nextPage = overrides.page !== undefined ? overrides.page : page;
    const nextPageSize =
      overrides.pageSize !== undefined ? overrides.pageSize : pageSize;

    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    if (nextMonth && nextMonth !== "ALL") params.set("billingMonth", nextMonth);
    if (nextArea && nextArea !== "ALL") params.set("areaId", nextArea);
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
    selectedMonth !== "ALL" ||
    selectedArea !== "ALL" ||
    selectedStatus !== "ALL";

  const startRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRow = Math.min(totalCount, page * pageSize);
  const isAdmin = userRole === "ADMIN";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Billing &amp; Invoices
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Generate monthly subscriber bills, create ad-hoc charges, and review
            carried-forward arrears.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" onClick={() => setAdHocDialogOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Create Ad-hoc Bill
          </Button>
          <Button onClick={() => setBulkDialogOpen(true)}>
            <Sparkles className="mr-2 h-4 w-4" />
            Generate Monthly Bills
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
            <label
              htmlFor="bills-search"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="bills-search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    navigateWithParams({ search: searchValue, page: 1 });
                  }
                }}
                placeholder="Bill #, customer, phone, or PPPoE..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">
              Month
            </span>
            <Select
              value={selectedMonth}
              onValueChange={(value) =>
                navigateWithParams({ billingMonth: value ?? "ALL", page: 1 })
              }
              items={monthFilterItems}
            >
              <SelectTrigger aria-label="Month" className="w-full">
                <SelectValue placeholder="All Months">
                  {monthLabelMap.get(selectedMonth) ?? "All Months"}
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

          <div className="md:col-span-3">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">
              Area
            </span>
            <Select
              value={selectedArea}
              onValueChange={(value) =>
                navigateWithParams({ areaId: value ?? "ALL", page: 1 })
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
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              No bills found
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {hasActiveFilters
                ? "No bills match your current filters. Try adjusting or resetting your filters."
                : "Generate monthly bills for active subscribers or create an ad-hoc invoice to get started."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Bill #
                  </TableHead>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Customer
                  </TableHead>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Month / Type
                  </TableHead>
                  <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Base + Arrears
                  </TableHead>
                  <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Total
                  </TableHead>
                  <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Paid
                  </TableHead>
                  <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Remaining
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
                {items.map((bill) => (
                  <TableRow key={bill.id} className="hover:bg-slate-50/70">
                    <TableCell className="align-top">
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {bill.billNumber}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        Due {format(new Date(bill.dueDate), "dd MMM yyyy")}
                      </div>
                    </TableCell>

                    <TableCell className="align-top">
                      <Link
                        href={`/subscribers/${bill.subscriberId}`}
                        className="font-medium text-slate-900 hover:text-blue-600 hover:underline"
                      >
                        {bill.subscriberName}
                      </Link>
                      <div className="text-xs text-slate-500">
                        {bill.subscriberPhone} · {bill.areaName}
                      </div>
                    </TableCell>

                    <TableCell className="align-top">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-medium text-slate-800">
                          {formatMonthDisplay(bill.billingMonth)}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                          {bill.billType === "MONTHLY" ? "Monthly" : "Ad-hoc"}
                        </span>
                      </div>
                      <p className="mt-0.5 max-w-[220px] truncate text-xs text-slate-500">
                        {bill.description}
                      </p>
                    </TableCell>

                    <TableCell className="text-right align-top tabular-nums">
                      <div className="text-sm text-slate-700">
                        {formatCurrency(bill.baseAmount, currencySymbol)}
                      </div>
                      {bill.previousBalance > 0 && (
                        <div className="text-xs font-medium text-amber-700">
                          + Arrears:{" "}
                          {formatCurrency(bill.previousBalance, currencySymbol)}
                        </div>
                      )}
                      {bill.discount > 0 && (
                        <div className="text-xs text-emerald-700">
                          - Disc: {formatCurrency(bill.discount, currencySymbol)}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="text-right align-top font-medium text-slate-900 tabular-nums">
                      {formatCurrency(bill.totalAmount, currencySymbol)}
                    </TableCell>

                    <TableCell className="text-right align-top text-emerald-700 tabular-nums">
                      {formatCurrency(bill.paidAmount, currencySymbol)}
                    </TableCell>

                    <TableCell className="text-right align-top font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(bill.remainingBalance, currencySymbol)}
                    </TableCell>

                    <TableCell className="align-top">
                      <BillStatusBadge status={bill.status} />
                    </TableCell>

                    <TableCell className="text-right align-top">
                      <div className="flex items-center justify-end gap-1.5">
                        {(bill.status === "UNPAID" ||
                          bill.status === "PARTIAL") && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setPayTargetBill(bill)}
                            className="text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                            title="Record payment"
                          >
                            <CreditCard className="mr-1 h-3.5 w-3.5" />
                            Pay
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailsBill(bill)}
                          title="View bill details"
                        >
                          <Eye className="mr-1 h-3.5 w-3.5" />
                          Details
                        </Button>

                        {isAdmin && bill.status !== "VOID" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setVoidTargetBill(bill)}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            title="Void bill"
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
            <span className="font-semibold">{totalCount}</span> bills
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

      <BulkGenerateBillsDialog
        open={bulkDialogOpen}
        onOpenChange={setBulkDialogOpen}
        defaultBillingMonth={
          selectedMonth !== "ALL" ? selectedMonth : undefined
        }
      />

      <CreateAdHocBillDialog
        open={adHocDialogOpen}
        onOpenChange={setAdHocDialogOpen}
        subscribers={subscribers}
        currencySymbol={currencySymbol}
      />

      <BillDetailsDialog
        bill={detailsBill}
        open={Boolean(detailsBill)}
        onOpenChange={(open) => {
          if (!open) setDetailsBill(null);
        }}
        currencySymbol={currencySymbol}
      />

      <VoidBillDialog
        bill={voidTargetBill}
        open={Boolean(voidTargetBill)}
        onOpenChange={(open) => {
          if (!open) setVoidTargetBill(null);
        }}
        currencySymbol={currencySymbol}
      />

      <RecordPaymentDialog
        open={Boolean(payTargetBill)}
        onOpenChange={(open) => {
          if (!open) setPayTargetBill(null);
        }}
        preselectedBill={preselectedPayableBill}
        currencySymbol={currencySymbol}
        collectorName={collectorName}
      />
    </div>
  );
}
