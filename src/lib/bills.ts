import { BillStatus, Prisma } from "@prisma/client";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { normalizePageSize } from "@/lib/subscribers";
import type { BillListItem, SelectOptionItem } from "@/types";

export interface BillFilters {
  search?: string;
  billingMonth?: string;
  status?: BillStatus | "ALL";
  areaId?: string;
  page?: number;
  pageSize?: number;
}

export interface PaginatedBillsResult {
  items: BillListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  currencySymbol: string;
  availableMonths: string[];
  areas: SelectOptionItem[];
  subscribers: SelectOptionItem[];
}

function toMoneyNumber(value: Prisma.Decimal | null | undefined): number {
  if (!value) return 0;
  return Number(value.toFixed(2));
}

export interface ComparableBillRef {
  id: string;
  billNumber: string;
  billingMonth: string | null;
  status: BillStatus;
  totalAmount: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
  createdAt: Date;
}

/**
 * Determines whether `candidate` precedes `target` chronologically for arrears carry-forward.
 */
export function isPriorBill(
  candidate: ComparableBillRef,
  target: ComparableBillRef
): boolean {
  if (candidate.id === target.id) return false;
  if (candidate.status === BillStatus.VOID) return false;

  if (
    candidate.billingMonth &&
    target.billingMonth &&
    candidate.billingMonth !== target.billingMonth
  ) {
    return candidate.billingMonth < target.billingMonth;
  }

  const candidateTime = candidate.createdAt.getTime();
  const targetTime = target.createdAt.getTime();
  if (candidateTime !== targetTime) {
    return candidateTime < targetTime;
  }

  return candidate.billNumber < target.billNumber;
}

/**
 * Computes carried-forward arrears (sum of remaining balances on prior open bills)
 * for a given target bill from a subscriber's open bill list.
 */
export function computePreviousBalanceForBill(
  target: ComparableBillRef,
  subscriberOpenBills: ComparableBillRef[]
): number {
  if (target.status === BillStatus.VOID) {
    return 0;
  }

  let arrears = new Prisma.Decimal(0);
  for (const candidate of subscriberOpenBills) {
    if (
      (candidate.status === BillStatus.UNPAID ||
        candidate.status === BillStatus.PARTIAL) &&
      isPriorBill(candidate, target)
    ) {
      arrears = arrears.plus(candidate.totalAmount.minus(candidate.paidAmount));
    }
  }
  return toMoneyNumber(arrears);
}

/**
 * Computes the next sequential bill number suffix for `INV-YYYYMM-XXXX`.
 */
export async function getNextBillSequence(
  tx: Prisma.TransactionClient,
  organizationId: string,
  yearMonthCompact: string
): Promise<number> {
  const prefix = `INV-${yearMonthCompact}-`;
  const existing = await tx.bill.findMany({
    where: { organizationId, billNumber: { startsWith: prefix } },
    select: { billNumber: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const suffix = row.billNumber.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  return maxSeq + 1;
}

export function formatBillNumber(
  yearMonthCompact: string,
  sequence: number
): string {
  return `INV-${yearMonthCompact}-${String(sequence).padStart(4, "0")}`;
}

/**
 * Fetches paginated bills with search/filters, arrears carry-forward, and filter options.
 */
export async function getBills(
  organizationId: string,
  filters: BillFilters = {}
): Promise<PaginatedBillsResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = normalizePageSize(filters.pageSize);
  const search = filters.search?.trim();

  const where: Prisma.BillWhereInput = {
    organizationId,
    ...(filters.billingMonth && filters.billingMonth !== "ALL"
      ? { billingMonth: filters.billingMonth }
      : {}),
    ...(filters.status && filters.status !== "ALL"
      ? { status: filters.status }
      : {}),
    ...(filters.areaId && filters.areaId !== "ALL"
      ? { subscriber: { areaId: filters.areaId } }
      : {}),
    ...(search
      ? {
          OR: [
            { billNumber: { contains: search, mode: "insensitive" } },
            {
              subscriber: {
                fullName: { contains: search, mode: "insensitive" },
              },
            },
            {
              subscriber: {
                phone: { contains: search, mode: "insensitive" },
              },
            },
            {
              subscriber: {
                pppoeUsername: { contains: search, mode: "insensitive" },
              },
            },
          ],
        }
      : {}),
  };

  const [
    totalCount,
    rows,
    setting,
    distinctMonthRows,
    areaRows,
    subscriberRows,
  ] = await Promise.all([
    prisma.bill.count({ where }),
    prisma.bill.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { billNumber: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        subscriber: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            pppoeUsername: true,
            areaId: true,
            area: { select: { name: true } },
          },
        },
        createdBy: { select: { fullName: true } },
      },
    }),
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true },
    }),
    prisma.bill.findMany({
      where: { organizationId, billingMonth: { not: null } },
      distinct: ["billingMonth"],
      select: { billingMonth: true },
      orderBy: { billingMonth: "desc" },
    }),
    prisma.area.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, isActive: true },
    }),
    prisma.subscriber.findMany({
      where: { organizationId, isDeleted: false },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        fullName: true,
        phone: true,
        pppoeUsername: true,
        status: true,
        area: { select: { name: true } },
      },
    }),
  ]);

  // Batch fetch open bills for all subscribers present on this page to compute previousBalance
  const pageSubscriberIds = Array.from(
    new Set(rows.map((r) => r.subscriberId))
  );
  const openBillsBySubscriber = new Map<string, ComparableBillRef[]>();

  if (pageSubscriberIds.length > 0) {
    const openBills = await prisma.bill.findMany({
      where: {
        organizationId,
        subscriberId: { in: pageSubscriberIds },
        status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] },
      },
      select: {
        id: true,
        subscriberId: true,
        billNumber: true,
        billingMonth: true,
        status: true,
        totalAmount: true,
        paidAmount: true,
        createdAt: true,
      },
    });

    for (const bill of openBills) {
      const list = openBillsBySubscriber.get(bill.subscriberId) ?? [];
      list.push(bill);
      openBillsBySubscriber.set(bill.subscriberId, list);
    }
  }

  const items: BillListItem[] = rows.map((bill) => {
    const subOpenBills = openBillsBySubscriber.get(bill.subscriberId) ?? [];
    const previousBalance = computePreviousBalanceForBill(bill, subOpenBills);
    const remaining =
      bill.status === BillStatus.VOID
        ? new Prisma.Decimal(0)
        : bill.totalAmount.minus(bill.paidAmount);

    return {
      id: bill.id,
      billNumber: bill.billNumber,
      subscriberId: bill.subscriberId,
      subscriberName: bill.subscriber.fullName,
      subscriberPhone: bill.subscriber.phone,
      subscriberPppoe: bill.subscriber.pppoeUsername,
      areaId: bill.subscriber.areaId,
      areaName: bill.subscriber.area.name,
      billType: bill.billType,
      billingMonth: bill.billingMonth,
      description: bill.description,
      baseAmount: toMoneyNumber(bill.baseAmount),
      extraCharges: toMoneyNumber(bill.extraCharges),
      discount: toMoneyNumber(bill.discount),
      totalAmount: toMoneyNumber(bill.totalAmount),
      paidAmount: toMoneyNumber(bill.paidAmount),
      remainingBalance: toMoneyNumber(remaining),
      previousBalance,
      status: bill.status,
      dueDate: bill.dueDate.toISOString(),
      voidReason: bill.voidReason,
      voidedAt: bill.voidedAt ? bill.voidedAt.toISOString() : null,
      createdByName: bill.createdBy.fullName,
      createdAt: bill.createdAt.toISOString(),
    };
  });

  const currentMonth = format(new Date(), "yyyy-MM");
  const monthSet = new Set<string>([currentMonth]);
  for (const row of distinctMonthRows) {
    if (row.billingMonth) {
      monthSet.add(row.billingMonth);
    }
  }
  const availableMonths = Array.from(monthSet).sort((a, b) =>
    b.localeCompare(a)
  );

  return {
    items,
    totalCount,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    currencySymbol: setting?.currencySymbol ?? "PKR",
    availableMonths,
    areas: areaRows.map((a) => ({
      id: a.id,
      name: a.name,
      isActive: a.isActive,
    })),
    subscribers: subscriberRows.map((s) => ({
      id: s.id,
      name: s.fullName,
      subtitle: `${s.phone}${s.pppoeUsername ? ` · ${s.pppoeUsername}` : ""} · ${s.area.name}`,
      isActive: s.status === "ACTIVE",
    })),
  };
}
