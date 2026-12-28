import { BillStatus, PaymentMethod, Prisma, Role } from "@prisma/client";
import { endOfDay, format, isValid, parse, startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import type {
  CollectionCollectorBreakdown,
  CollectionMethodBreakdown,
  CollectionPaymentItem,
  CollectionReportResult,
  DefaulterItem,
  DefaultersReportResult,
  MonthlyAreaBreakdownItem,
  MonthlyBillingSummaryResult,
  ReportFilterOptions,
} from "@/types";

export interface CollectionReportFilters {
  startDate?: string;
  endDate?: string;
  collectedById?: string;
  method?: PaymentMethod | "ALL";
}

export interface DefaultersReportFilters {
  areaId?: string;
  minBalance?: number;
}

export interface MonthlySummaryFilters {
  billingMonth?: string;
}

function toMoneyNumber(value: Prisma.Decimal | null | undefined): number {
  if (!value) return 0;
  return Number(value.toFixed(2));
}

function parseDateFilter(
  value: string | undefined,
  fallback: Date
): { date: Date; formatted: string } {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const parsed = parse(value.trim(), "yyyy-MM-dd", new Date());
    if (isValid(parsed)) {
      return { date: parsed, formatted: value.trim() };
    }
  }
  return { date: fallback, formatted: format(fallback, "yyyy-MM-dd") };
}

/**
 * Fetches filter options shared across /reports tabs (currency, all areas including inactive,
 * all staff collectors including inactive, and distinct billing months).
 */
export async function getReportFilterOptions(
  organizationId: string
): Promise<ReportFilterOptions> {
  const [setting, areaRows, userRows, distinctMonthRows] = await Promise.all([
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true },
    }),
    prisma.area.findMany({
      where: { organizationId },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      select: { id: true, name: true, isActive: true },
    }),
    prisma.user.findMany({
      where: {
        organizationId,
        role: { in: [Role.ADMIN, Role.CASHIER] },
      },
      orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
      select: { id: true, fullName: true, role: true, isActive: true },
    }),
    prisma.bill.findMany({
      where: { organizationId, billingMonth: { not: null } },
      distinct: ["billingMonth"],
      select: { billingMonth: true },
    }),
  ]);

  const currentMonth = format(new Date(), "yyyy-MM");
  const monthSet = new Set<string>([currentMonth]);
  for (const row of distinctMonthRows) {
    if (row.billingMonth) {
      monthSet.add(row.billingMonth);
    }
  }

  return {
    currencySymbol: setting?.currencySymbol ?? "PKR",
    areas: areaRows.map((a) => ({
      id: a.id,
      name: a.name,
      isActive: a.isActive,
    })),
    collectors: userRows.map((u) => ({
      id: u.id,
      name: u.fullName,
      subtitle: u.role,
      isActive: u.isActive,
    })),
    availableMonths: Array.from(monthSet).sort((a, b) => b.localeCompare(a)),
  };
}

/**
 * Daily / Date-Range Collection Report (always excludes voided payments).
 */
export async function getCollectionReport(
  organizationId: string,
  filters: CollectionReportFilters = {}
): Promise<CollectionReportResult> {
  const today = new Date();
  const parsedStart = parseDateFilter(filters.startDate, today);
  const parsedEnd = parseDateFilter(filters.endDate, parsedStart.date);

  const rangeStart = startOfDay(parsedStart.date);
  const rangeEnd = endOfDay(
    parsedEnd.date < parsedStart.date ? parsedStart.date : parsedEnd.date
  );
  const endDateStr =
    parsedEnd.date < parsedStart.date
      ? parsedStart.formatted
      : parsedEnd.formatted;

  const where: Prisma.PaymentWhereInput = {
    organizationId,
    isVoided: false,
    paidAt: { gte: rangeStart, lte: rangeEnd },
    ...(filters.collectedById && filters.collectedById !== "ALL"
      ? { collectedById: filters.collectedById }
      : {}),
    ...(filters.method && filters.method !== "ALL"
      ? { paymentMethod: filters.method }
      : {}),
  };

  const [rows, setting] = await Promise.all([
    prisma.payment.findMany({
      where,
      orderBy: [{ paidAt: "desc" }, { receiptNumber: "desc" }],
      include: {
        bill: { select: { billNumber: true } },
        subscriber: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            area: { select: { name: true } },
          },
        },
        collectedBy: {
          select: { id: true, fullName: true, isActive: true },
        },
      },
    }),
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true },
    }),
  ]);

  let totalDecimal = new Prisma.Decimal(0);
  const methodMap = new Map<
    PaymentMethod,
    { count: number; total: Prisma.Decimal }
  >();
  const collectorMap = new Map<
    string,
    {
      collectorId: string;
      collectorName: string;
      isActive: boolean;
      cash: Prisma.Decimal;
      nonCash: Prisma.Decimal;
      total: Prisma.Decimal;
      count: number;
    }
  >();

  const items: CollectionPaymentItem[] = rows.map((p) => {
    totalDecimal = totalDecimal.plus(p.amount);

    const methodEntry = methodMap.get(p.paymentMethod) ?? {
      count: 0,
      total: new Prisma.Decimal(0),
    };
    methodEntry.count += 1;
    methodEntry.total = methodEntry.total.plus(p.amount);
    methodMap.set(p.paymentMethod, methodEntry);

    const colEntry = collectorMap.get(p.collectedBy.id) ?? {
      collectorId: p.collectedBy.id,
      collectorName: p.collectedBy.fullName,
      isActive: p.collectedBy.isActive,
      cash: new Prisma.Decimal(0),
      nonCash: new Prisma.Decimal(0),
      total: new Prisma.Decimal(0),
      count: 0,
    };
    if (p.paymentMethod === PaymentMethod.CASH) {
      colEntry.cash = colEntry.cash.plus(p.amount);
    } else {
      colEntry.nonCash = colEntry.nonCash.plus(p.amount);
    }
    colEntry.total = colEntry.total.plus(p.amount);
    colEntry.count += 1;
    collectorMap.set(p.collectedBy.id, colEntry);

    return {
      id: p.id,
      receiptNumber: p.receiptNumber,
      paidAt: p.paidAt.toISOString(),
      billNumber: p.bill.billNumber,
      subscriberId: p.subscriber.id,
      subscriberName: p.subscriber.fullName,
      subscriberPhone: p.subscriber.phone,
      areaName: p.subscriber.area.name,
      amount: toMoneyNumber(p.amount),
      paymentMethod: p.paymentMethod,
      referenceNumber: p.referenceNumber,
      collectedById: p.collectedBy.id,
      collectedByName: p.collectedBy.fullName,
    };
  });

  const methodBreakdown: CollectionMethodBreakdown[] = Array.from(
    methodMap.entries()
  )
    .map(([method, data]) => ({
      method,
      count: data.count,
      totalAmount: toMoneyNumber(data.total),
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  const collectorBreakdown: CollectionCollectorBreakdown[] = Array.from(
    collectorMap.values()
  )
    .map((c) => ({
      collectorId: c.collectorId,
      collectorName: c.collectorName,
      isActive: c.isActive,
      cashAmount: toMoneyNumber(c.cash),
      nonCashAmount: toMoneyNumber(c.nonCash),
      totalAmount: toMoneyNumber(c.total),
      count: c.count,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  return {
    startDate: parsedStart.formatted,
    endDate: endDateStr,
    totalCollected: toMoneyNumber(totalDecimal),
    paymentCount: items.length,
    methodBreakdown,
    collectorBreakdown,
    items,
    currencySymbol: setting?.currencySymbol ?? "PKR",
  };
}

/**
 * Pending / Defaulters Report aggregating open unpaid/partial bills per subscriber
 * (always excludes VOID bills).
 */
export async function getDefaultersReport(
  organizationId: string,
  filters: DefaultersReportFilters = {}
): Promise<DefaultersReportResult> {
  const minBalance =
    typeof filters.minBalance === "number" &&
    Number.isFinite(filters.minBalance) &&
    filters.minBalance > 0
      ? filters.minBalance
      : 0;

  const [openBills, setting] = await Promise.all([
    prisma.bill.findMany({
      where: {
        organizationId,
        status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] },
        subscriber: {
          organizationId,
          isDeleted: false,
          ...(filters.areaId && filters.areaId !== "ALL"
            ? { areaId: filters.areaId }
            : {}),
        },
      },
      select: {
        id: true,
        dueDate: true,
        totalAmount: true,
        paidAmount: true,
        subscriber: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            pppoeUsername: true,
            areaId: true,
            area: { select: { name: true } },
            package: { select: { name: true } },
          },
        },
      },
    }),
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true },
    }),
  ]);

  const bySub = new Map<
    string,
    {
      subscriberId: string;
      fullName: string;
      phone: string;
      pppoeUsername: string | null;
      areaId: string;
      areaName: string;
      packageName: string;
      unpaidBillsCount: number;
      pending: Prisma.Decimal;
      oldestDueDate: Date;
    }
  >();

  for (const bill of openBills) {
    const remaining = bill.totalAmount.minus(bill.paidAmount);
    if (remaining.lte(0)) continue;

    const existing = bySub.get(bill.subscriber.id);
    if (!existing) {
      bySub.set(bill.subscriber.id, {
        subscriberId: bill.subscriber.id,
        fullName: bill.subscriber.fullName,
        phone: bill.subscriber.phone,
        pppoeUsername: bill.subscriber.pppoeUsername,
        areaId: bill.subscriber.areaId,
        areaName: bill.subscriber.area.name,
        packageName: bill.subscriber.package.name,
        unpaidBillsCount: 1,
        pending: remaining,
        oldestDueDate: bill.dueDate,
      });
    } else {
      existing.unpaidBillsCount += 1;
      existing.pending = existing.pending.plus(remaining);
      if (bill.dueDate < existing.oldestDueDate) {
        existing.oldestDueDate = bill.dueDate;
      }
    }
  }

  let totalSum = new Prisma.Decimal(0);
  const items: DefaulterItem[] = [];

  for (const sub of bySub.values()) {
    const pendingNum = toMoneyNumber(sub.pending);
    if (pendingNum <= 0 || pendingNum < minBalance) continue;

    totalSum = totalSum.plus(sub.pending);
    items.push({
      subscriberId: sub.subscriberId,
      fullName: sub.fullName,
      phone: sub.phone,
      pppoeUsername: sub.pppoeUsername,
      areaId: sub.areaId,
      areaName: sub.areaName,
      packageName: sub.packageName,
      unpaidBillsCount: sub.unpaidBillsCount,
      totalPending: pendingNum,
      oldestDueDate: sub.oldestDueDate.toISOString(),
    });
  }

  items.sort((a, b) =>
    b.totalPending !== a.totalPending
      ? b.totalPending - a.totalPending
      : a.fullName.localeCompare(b.fullName)
  );

  return {
    totalPendingSum: toMoneyNumber(totalSum),
    defaultersCount: items.length,
    items,
    currencySymbol: setting?.currencySymbol ?? "PKR",
  };
}

/**
 * Monthly Billing Summary report grouped by Area (always excludes VOID bills).
 */
export async function getMonthlyBillingSummary(
  organizationId: string,
  filters: MonthlySummaryFilters = {}
): Promise<MonthlyBillingSummaryResult> {
  const billingMonth =
    filters.billingMonth &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(filters.billingMonth.trim())
      ? filters.billingMonth.trim()
      : format(new Date(), "yyyy-MM");

  const [bills, setting] = await Promise.all([
    prisma.bill.findMany({
      where: {
        organizationId,
        billingMonth,
        status: { not: BillStatus.VOID },
      },
      select: {
        totalAmount: true,
        paidAmount: true,
        subscriber: {
          select: {
            areaId: true,
            area: { select: { name: true, isActive: true } },
          },
        },
      },
    }),
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true },
    }),
  ]);

  let totalBilledDec = new Prisma.Decimal(0);
  let totalCollectedDec = new Prisma.Decimal(0);
  let totalPendingDec = new Prisma.Decimal(0);

  const byArea = new Map<
    string,
    {
      areaId: string;
      areaName: string;
      isActive: boolean;
      billsCount: number;
      billed: Prisma.Decimal;
      collected: Prisma.Decimal;
      pending: Prisma.Decimal;
    }
  >();

  for (const bill of bills) {
    const remaining = Prisma.Decimal.max(
      new Prisma.Decimal(0),
      bill.totalAmount.minus(bill.paidAmount)
    );
    totalBilledDec = totalBilledDec.plus(bill.totalAmount);
    totalCollectedDec = totalCollectedDec.plus(bill.paidAmount);
    totalPendingDec = totalPendingDec.plus(remaining);

    const area = byArea.get(bill.subscriber.areaId) ?? {
      areaId: bill.subscriber.areaId,
      areaName: bill.subscriber.area.name,
      isActive: bill.subscriber.area.isActive,
      billsCount: 0,
      billed: new Prisma.Decimal(0),
      collected: new Prisma.Decimal(0),
      pending: new Prisma.Decimal(0),
    };
    area.billsCount += 1;
    area.billed = area.billed.plus(bill.totalAmount);
    area.collected = area.collected.plus(bill.paidAmount);
    area.pending = area.pending.plus(remaining);
    byArea.set(bill.subscriber.areaId, area);
  }

  const totalBilled = toMoneyNumber(totalBilledDec);
  const totalCollected = toMoneyNumber(totalCollectedDec);
  const totalPending = toMoneyNumber(totalPendingDec);
  const collectionRatePercent =
    totalBilled > 0
      ? Math.round((totalCollected / totalBilled) * 1000) / 10
      : 0;

  const areaBreakdown: MonthlyAreaBreakdownItem[] = Array.from(
    byArea.values()
  )
    .map((a) => {
      const billed = toMoneyNumber(a.billed);
      const collected = toMoneyNumber(a.collected);
      const pending = toMoneyNumber(a.pending);
      return {
        areaId: a.areaId,
        areaName: a.areaName,
        isActive: a.isActive,
        billsCount: a.billsCount,
        totalBilled: billed,
        totalCollected: collected,
        totalPending: pending,
        collectionRatePercent:
          billed > 0 ? Math.round((collected / billed) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) =>
      b.totalBilled !== a.totalBilled
        ? b.totalBilled - a.totalBilled
        : a.areaName.localeCompare(b.areaName)
    );

  return {
    billingMonth,
    billsCount: bills.length,
    totalBilled,
    totalCollected,
    totalPending,
    collectionRatePercent,
    areaBreakdown,
    currencySymbol: setting?.currencySymbol ?? "PKR",
  };
}
