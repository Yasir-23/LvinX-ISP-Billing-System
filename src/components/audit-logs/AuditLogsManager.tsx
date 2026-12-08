"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import type { AuditLogItem, SelectOptionItem } from "@/types";

interface AuditLogsManagerProps {
  items: AuditLogItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  actors: SelectOptionItem[];
  availableActions: string[];
  availableEntityTypes: string[];
  initialFilters: {
    search: string;
    actorId: string;
    action: string;
    entityType: string;
  };
}

const PAGE_SIZE_ITEMS: Array<{ value: string; label: string }> = [
  { value: "25", label: "25" },
  { value: "50", label: "50" },
  { value: "100", label: "100" },
];

export function AuditLogsManager({
  items,
  totalCount,
  page,
  pageSize,
  totalPages,
  actors,
  availableActions,
  availableEntityTypes,
  initialFilters,
}: AuditLogsManagerProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [searchValue, setSearchValue] = useState(initialFilters.search);
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const isFirstRender = useRef(true);

  const actorFilterItems = useMemo(
    () => [
      { value: "ALL", label: "All Staff" },
      ...actors.map((a) => ({
        value: a.id,
        label: a.isActive === false ? `${a.name} (Inactive)` : a.name,
      })),
    ],
    [actors]
  );

  const actionFilterItems = useMemo(
    () => [
      { value: "ALL", label: "All Actions" },
      ...availableActions.map((act) => ({
        value: act,
        label: act,
      })),
    ],
    [availableActions]
  );

  const entityFilterItems = useMemo(
    () => [
      { value: "ALL", label: "All Entities" },
      ...availableEntityTypes.map((entity) => ({
        value: entity,
        label: entity,
      })),
    ],
    [availableEntityTypes]
  );

  const actorLabelMap = useMemo(
    () => new Map(actorFilterItems.map((o) => [o.value, o.label])),
    [actorFilterItems]
  );
  const actionLabelMap = useMemo(
    () => new Map(actionFilterItems.map((o) => [o.value, o.label])),
    [actionFilterItems]
  );
  const entityLabelMap = useMemo(
    () => new Map(entityFilterItems.map((o) => [o.value, o.label])),
    [entityFilterItems]
  );

  const selectedActor = initialFilters.actorId || "ALL";
  const selectedAction = initialFilters.action || "ALL";
  const selectedEntity = initialFilters.entityType || "ALL";

  const navigateWithParams = (overrides: {
    search?: string;
    actorId?: string;
    action?: string;
    entityType?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const params = new URLSearchParams();

    const nextSearch =
      overrides.search !== undefined ? overrides.search : searchValue;
    const nextActor =
      overrides.actorId !== undefined ? overrides.actorId : selectedActor;
    const nextAction =
      overrides.action !== undefined ? overrides.action : selectedAction;
    const nextEntity =
      overrides.entityType !== undefined
        ? overrides.entityType
        : selectedEntity;
    const nextPage = overrides.page !== undefined ? overrides.page : page;
    const nextPageSize =
      overrides.pageSize !== undefined ? overrides.pageSize : pageSize;

    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    if (nextActor && nextActor !== "ALL") params.set("actorId", nextActor);
    if (nextAction && nextAction !== "ALL") params.set("action", nextAction);
    if (nextEntity && nextEntity !== "ALL") params.set("entityType", nextEntity);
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
    selectedActor !== "ALL" ||
    selectedAction !== "ALL" ||
    selectedEntity !== "ALL";

  const startRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRow = Math.min(totalCount, page * pageSize);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          System Audit Logs
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Immutable administrative security trail of staff actions, billing
          operations, and payment voids.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
            <label
              htmlFor="audit-search"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="audit-search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    navigateWithParams({ search: searchValue, page: 1 });
                  }
                }}
                placeholder="Search action, entity, target ID, or staff..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">
              Actor / Staff
            </span>
            <Select
              value={selectedActor}
              onValueChange={(value) =>
                navigateWithParams({ actorId: value ?? "ALL", page: 1 })
              }
              items={actorFilterItems}
            >
              <SelectTrigger aria-label="Actor / Staff" className="w-full">
                <SelectValue placeholder="All Staff">
                  {actorLabelMap.get(selectedActor) ?? "All Staff"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {actorFilterItems.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="md:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">
              Action
            </span>
            <Select
              value={selectedAction}
              onValueChange={(value) =>
                navigateWithParams({ action: value ?? "ALL", page: 1 })
              }
              items={actionFilterItems}
            >
              <SelectTrigger aria-label="Action" className="w-full">
                <SelectValue placeholder="All Actions">
                  {actionLabelMap.get(selectedAction) ?? "All Actions"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {actionFilterItems.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="md:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">
              Entity Type
            </span>
            <Select
              value={selectedEntity}
              onValueChange={(value) =>
                navigateWithParams({ entityType: value ?? "ALL", page: 1 })
              }
              items={entityFilterItems}
            >
              <SelectTrigger aria-label="Entity Type" className="w-full">
                <SelectValue placeholder="All Entities">
                  {entityLabelMap.get(selectedEntity) ?? "All Entities"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {entityFilterItems.map((option) => (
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
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              No audit logs found
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {hasActiveFilters
                ? "No audit entries match your current filters."
                : "Audit entries will appear automatically as staff perform actions."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Timestamp
                  </TableHead>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Actor
                  </TableHead>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Action
                  </TableHead>
                  <TableHead className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Entity &amp; Target
                  </TableHead>
                  <TableHead className="text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Details
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((log) => (
                  <TableRow key={log.id} className="hover:bg-slate-50/70">
                    <TableCell className="align-top text-xs text-slate-600 tabular-nums">
                      {format(
                        new Date(log.createdAt),
                        "dd MMM yyyy, hh:mm:ss a"
                      )}
                    </TableCell>

                    <TableCell className="align-top">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-900">
                          {log.actorName}
                          {!log.actorIsActive && " (Inactive)"}
                        </span>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            log.actorRole === "ADMIN"
                              ? "border border-indigo-200 bg-indigo-50 text-indigo-700"
                              : "border border-sky-200 bg-sky-50 text-sky-700"
                          }`}
                        >
                          {log.actorRole}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="align-top">
                      <span className="inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                        {log.action}
                      </span>
                    </TableCell>

                    <TableCell className="align-top">
                      <div className="text-sm font-medium text-slate-800">
                        {log.entityType}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {log.entityId}
                      </div>
                    </TableCell>

                    <TableCell className="text-right align-top">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedLog(log)}
                      >
                        <Code2 className="mr-1.5 h-3.5 w-3.5" />
                        View Details
                      </Button>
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
            <span className="font-semibold">{totalCount}</span> logs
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

      <Dialog
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">
              {selectedLog?.action}
            </DialogTitle>
            <DialogDescription>
              {selectedLog
                ? `${selectedLog.entityType} (${selectedLog.entityId}) · by ${selectedLog.actorName}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedLog && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  Timestamp:{" "}
                  {format(
                    new Date(selectedLog.createdAt),
                    "dd MMM yyyy, hh:mm:ss a"
                  )}
                </span>
                <span>Role: {selectedLog.actorRole}</span>
              </div>

              <pre className="max-h-80 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs text-slate-100">
                {JSON.stringify(selectedLog.metadata ?? {}, null, 2)}
              </pre>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedLog(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
