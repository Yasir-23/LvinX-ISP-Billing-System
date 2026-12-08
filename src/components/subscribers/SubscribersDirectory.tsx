"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { SubscriberStatus } from "@prisma/client";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  RotateCcw,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { updateSubscriberStatus } from "@/actions/subscribers";
import { SubscriberFormDialog } from "@/components/subscribers/SubscriberFormDialog";
import { SubscriberStatusBadge } from "@/components/subscribers/SubscriberStatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import type { SelectOptionItem, SubscriberListItem } from "@/types";

interface SubscribersDirectoryProps {
  items: SubscriberListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  currencySymbol: string;
  areas: SelectOptionItem[];
  packages: SelectOptionItem[];
  initialFilters: {
    search: string;
    areaId: string;
    packageId: string;
    status: string;
  };
}

const STATUS_FILTER_ITEMS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "All Statuses" },
  { value: "ACTIVE", label: "ACTIVE" },
  { value: "SUSPENDED", label: "SUSPENDED" },
  { value: "DISCONNECTED", label: "DISCONNECTED" },
];

const PAGE_SIZE_ITEMS: Array<{ value: string; label: string }> = [
  { value: "25", label: "25" },
  { value: "50", label: "50" },
  { value: "100", label: "100" },
];

export function SubscribersDirectory({
  items,
  totalCount,
  page,
  pageSize,
  totalPages,
  currencySymbol,
  areas,
  packages,
  initialFilters,
}: SubscribersDirectoryProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const [searchValue, setSearchValue] = useState(initialFilters.search);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSubscriber, setEditingSubscriber] =
    useState<SubscriberListItem | null>(null);

  const isFirstRender = useRef(true);

  const areaFilterItems = useMemo(() => {
    return [
      { value: "ALL", label: "All Areas" },
      ...areas.map((area) => ({
        value: area.id,
        label: area.isActive ? area.name : `${area.name} (Inactive)`,
      })),
    ];
  }, [areas]);

  const packageFilterItems = useMemo(() => {
    return [
      { value: "ALL", label: "All Packages" },
      ...packages.map((pkg) => ({
        value: pkg.id,
        label: pkg.isActive ? pkg.name : `${pkg.name} (Inactive)`,
      })),
    ];
  }, [packages]);

  const areaLabelMap = useMemo(
    () => new Map(areaFilterItems.map((item) => [item.value, item.label])),
    [areaFilterItems]
  );

  const packageLabelMap = useMemo(
    () => new Map(packageFilterItems.map((item) => [item.value, item.label])),
    [packageFilterItems]
  );

  const statusLabelMap = useMemo(
    () => new Map(STATUS_FILTER_ITEMS.map((item) => [item.value, item.label])),
    []
  );

  const navigateWithFilters = (overrides: {
    search?: string;
    areaId?: string;
    packageId?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const nextSearch =
      overrides.search !== undefined ? overrides.search : searchValue;
    const nextArea =
      overrides.areaId !== undefined
        ? overrides.areaId
        : initialFilters.areaId;
    const nextPackage =
      overrides.packageId !== undefined
        ? overrides.packageId
        : initialFilters.packageId;
    const nextStatus =
      overrides.status !== undefined
        ? overrides.status
        : initialFilters.status;
    const nextPage = overrides.page !== undefined ? overrides.page : 1;
    const nextPageSize =
      overrides.pageSize !== undefined ? overrides.pageSize : pageSize;

    const params = new URLSearchParams();
    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    if (nextArea && nextArea !== "ALL") params.set("areaId", nextArea);
    if (nextPackage && nextPackage !== "ALL") {
      params.set("packageId", nextPackage);
    }
    if (nextStatus && nextStatus !== "ALL") params.set("status", nextStatus);
    if (nextPage > 1 || overrides.pageSize !== undefined) {
      params.set("page", String(nextPage));
    }
    if (nextPageSize !== 25 || overrides.pageSize !== undefined) {
      params.set("pageSize", String(nextPageSize));
    }

    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  };

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const timer = setTimeout(() => {
      if (searchValue.trim() !== initialFilters.search.trim()) {
        navigateWithFilters({ search: searchValue, page: 1 });
      }
    }, 300);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue]);

  const hasActiveFilters =
    Boolean(searchValue.trim()) ||
    initialFilters.areaId !== "ALL" ||
    initialFilters.packageId !== "ALL" ||
    initialFilters.status !== "ALL";

  const handleResetFilters = () => {
    setSearchValue("");
    router.replace(pathname);
  };

  const handleStatusChange = (
    subscriber: SubscriberListItem,
    newStatus: SubscriberStatus
  ) => {
    if (subscriber.status === newStatus) return;

    startTransition(async () => {
      const result = await updateSubscriberStatus(subscriber.id, newStatus);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        `${result.data.fullName} marked as ${result.data.status}.`
      );
      router.refresh();
    });
  };

  const startRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRow = Math.min(totalCount, page * pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Subscribers Directory
          </h2>
          <p className="text-sm text-slate-500">
            Search customers, manage connection statuses, and review outstanding dues.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditingSubscriber(null);
            setDialogOpen(true);
          }}
          className="bg-blue-600 text-white hover:bg-blue-700"
        >
          <UserPlus className="h-4 w-4" />
          Add Subscriber
        </Button>
      </div>

      {/* Directory Card with Filter Toolbar & Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative w-full xl:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search name, phone, or PPPoE..."
              aria-label="Search subscribers"
              className="bg-white pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">Area</span>
              <Select
                value={initialFilters.areaId}
                items={areaFilterItems}
                onValueChange={(value) =>
                  navigateWithFilters({ areaId: value ?? "ALL", page: 1 })
                }
              >
                <SelectTrigger
                  aria-label="Area filter"
                  className="w-40 bg-white"
                >
                  <SelectValue placeholder="All Areas">
                    {areaLabelMap.get(initialFilters.areaId) ?? "All Areas"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {areaFilterItems.map((area) => (
                    <SelectItem key={area.value} value={area.value}>
                      {area.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">
                Package
              </span>
              <Select
                value={initialFilters.packageId}
                items={packageFilterItems}
                onValueChange={(value) =>
                  navigateWithFilters({ packageId: value ?? "ALL", page: 1 })
                }
              >
                <SelectTrigger
                  aria-label="Package filter"
                  className="w-44 bg-white"
                >
                  <SelectValue placeholder="All Packages">
                    {packageLabelMap.get(initialFilters.packageId) ??
                      "All Packages"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {packageFilterItems.map((pkg) => (
                    <SelectItem key={pkg.value} value={pkg.value}>
                      {pkg.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">
                Status
              </span>
              <Select
                value={initialFilters.status}
                items={STATUS_FILTER_ITEMS}
                onValueChange={(value) =>
                  navigateWithFilters({ status: value ?? "ALL", page: 1 })
                }
              >
                <SelectTrigger
                  aria-label="Status filter"
                  className="w-40 bg-white"
                >
                  <SelectValue placeholder="All Statuses">
                    {statusLabelMap.get(initialFilters.status) ??
                      "All Statuses"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {STATUS_FILTER_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="text-slate-600"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Users className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              {hasActiveFilters
                ? "No matching subscribers found"
                : "No subscribers yet"}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              {hasActiveFilters
                ? "Try clearing your search term or switching Area, Package, or Status filters."
                : "Add your first subscriber to start managing plans and monthly billing."}
            </p>
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="mt-4"
              >
                Clear Filters
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingSubscriber(null);
                  setDialogOpen(true);
                }}
                className="mt-4 bg-blue-600 text-white hover:bg-blue-700"
              >
                <UserPlus className="h-4 w-4" />
                Add Subscriber
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow className="border-slate-200 hover:bg-slate-50">
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Customer
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Phone
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Area
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Package Detail
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Status
                    </TableHead>
                    <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Outstanding Balance
                    </TableHead>
                    <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((sub) => (
                    <TableRow
                      key={sub.id}
                      className="border-slate-100 transition-colors hover:bg-slate-50/80"
                    >
                      <TableCell className="px-4 py-3">
                        <Link
                          href={`/subscribers/${sub.id}`}
                          className="font-medium text-slate-900 hover:text-blue-600 hover:underline"
                        >
                          {sub.fullName}
                        </Link>
                        {sub.pppoeUsername && (
                          <p className="mt-0.5 font-mono text-xs text-slate-500">
                            {sub.pppoeUsername}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 font-mono text-xs text-slate-700">
                        {sub.phone}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-sm text-slate-600">
                        {sub.areaName}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <p className="text-sm font-medium text-slate-900">
                          {sub.packageName}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatCurrency(
                            sub.effectiveMonthlyPrice,
                            currencySymbol
                          )}
                          {sub.customPrice !== null && (
                            <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                              Custom
                            </span>
                          )}
                        </p>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <SubscriberStatusBadge status={sub.status} />
                      </TableCell>
                      <TableCell
                        className={cn(
                          "px-4 py-3 text-right font-semibold tabular-nums",
                          sub.outstandingBalance > 0
                            ? "text-rose-700"
                            : "text-slate-700"
                        )}
                      >
                        {formatCurrency(sub.outstandingBalance, currencySymbol)}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/subscribers/${sub.id}`}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "border-slate-200 text-slate-700"
                            )}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Profile
                          </Link>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingSubscriber(sub);
                              setDialogOpen(true);
                            }}
                            className="border-slate-200 text-slate-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isPending}
                                  className="border-slate-200 text-slate-700"
                                />
                              }
                            >
                              Status
                              <ChevronDown className="h-3.5 w-3.5" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => handleStatusChange(sub, "ACTIVE")}
                              >
                                Set ACTIVE
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  handleStatusChange(sub, "SUSPENDED")
                                }
                              >
                                Set SUSPENDED
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  handleStatusChange(sub, "DISCONNECTED")
                                }
                              >
                                Set DISCONNECTED
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-4">
                <span className="tabular-nums">
                  Showing {startRow}–{endRow} of {totalCount}
                </span>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500">Rows per page</span>
                  <Select
                    value={String(pageSize)}
                    items={PAGE_SIZE_ITEMS}
                    onValueChange={(value) => {
                      const nextSize = Number(value ?? "25");
                      navigateWithFilters({ pageSize: nextSize, page: 1 });
                    }}
                  >
                    <SelectTrigger
                      size="sm"
                      aria-label="Rows per page"
                      className="w-20 bg-white tabular-nums"
                    >
                      <SelectValue>{String(pageSize)}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {PAGE_SIZE_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => navigateWithFilters({ page: page - 1 })}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </Button>
                <span className="tabular-nums">
                  Page {page} of {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => navigateWithFilters({ page: page + 1 })}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <SubscriberFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        subscriber={editingSubscriber}
        areas={areas}
        packages={packages}
        currencySymbol={currencySymbol}
      />
    </div>
  );
}
