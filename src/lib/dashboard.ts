import {
  BillStatus,
  PaymentMethod,
  Prisma,
  SubscriberStatus,
} from "@prisma/client";
import { endOfDay, endOfMonth, format, startOfDay, startOfMonth } from "date-fns";
import { prisma } from "@/lib/prisma";

export interface RecentPaymentItem {
  id: string;
  receiptNumber: string;
  paidAt: string;
  amount: number;
  paymentMethod: PaymentMethod;
  referenceNumber: string | null;
  subscriberName: string;
  subscriberPppoe: string | null;
  collectedByName: string;
}

export interface DashboardKpis {
  currencySymbol: string;
  ispName: string;
  billingMonth: string;
  activeSubscribers: number;
  suspendedSubscribers: number;
  disconnectedSubscribers: number;
  currentMonthBilled: number;
  currentMonthCollected: number;
  collectionRatePercent: number;
  totalPendingBalance: number;
  pendingBillsCount: number;
  todayCollected: number;
  todayCashCollected: number;
  todayUserCollected: number;
  todayUserCashCollected: number;
  recentPayments: RecentPaymentItem[];
}

function toMoneyNumber(value: Prisma.Decimal | null | undefined): number {
  if (!value) return 0;
  return Number(value.toFixed(2));
}

/**
 * Fetches live operational KPIs and recent payments strictly scoped to an organization.
 */
export async function getDashboardKpis(
  organizationId: string,
  currentUserId: string,
  referenceDate: Date = new Date()
): Promise<DashboardKpis> {
  const billingMonth = format(referenceDate, "yyyy-MM");
  const monthStart = startOfMonth(referenceDate);
  const monthEnd = endOfMonth(referenceDate);
  const dayStart = startOfDay(referenceDate);
  const dayEnd = endOfDay(referenceDate);

  const [
    companySetting,
    subscriberGroups,
    monthlyBilledAgg,
    monthlyCollectedAgg,
    pendingBillsAgg,
    todayCollectedAgg,
    todayCashAgg,
    todayUserCollectedAgg,
    todayUserCashAgg,
    recentPaymentsRows,
  ] = await Promise.all([
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true, ispName: true },
    }),
    prisma.subscriber.groupBy({
      by: ["status"],
      where: { organizationId, isDeleted: false },
      _count: { _all: true },
    }),
    prisma.bill.aggregate({
      where: {
        organizationId,
        billingMonth,
        status: { not: BillStatus.VOID },
      },
      _sum: { totalAmount: true },
    }),
    prisma.payment.aggregate({
      where: {
        organizationId,
        isVoided: false,
        paidAt: { gte: monthStart, lte: monthEnd },
      },
      _sum: { amount: true },
    }),
    prisma.bill.aggregate({
      where: {
        organizationId,
        status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] },
      },
      _sum: { totalAmount: true, paidAmount: true },
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: {
        organizationId,
        isVoided: false,
        paidAt: { gte: dayStart, lte: dayEnd },
      },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: {
        organizationId,
        isVoided: false,
        paymentMethod: PaymentMethod.CASH,
        paidAt: { gte: dayStart, lte: dayEnd },
      },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: {
        organizationId,
        isVoided: false,
        collectedById: currentUserId,
        paidAt: { gte: dayStart, lte: dayEnd },
      },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: {
        organizationId,
        isVoided: false,
        collectedById: currentUserId,
        paymentMethod: PaymentMethod.CASH,
        paidAt: { gte: dayStart, lte: dayEnd },
      },
      _sum: { amount: true },
    }),
    prisma.payment.findMany({
      where: { organizationId, isVoided: false },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 10,
      include: {
        subscriber: {
          select: { fullName: true, pppoeUsername: true },
        },
        collectedBy: {
          select: { fullName: true },
        },
      },
    }),
  ]);

  let activeSubscribers = 0;
  let suspendedSubscribers = 0;
  let disconnectedSubscribers = 0;

  for (const group of subscriberGroups) {
    if (group.status === SubscriberStatus.ACTIVE) {
      activeSubscribers = group._count._all;
    } else if (group.status === SubscriberStatus.SUSPENDED) {
      suspendedSubscribers = group._count._all;
    } else if (group.status === SubscriberStatus.DISCONNECTED) {
      disconnectedSubscribers = group._count._all;
    }
  }

  const currentMonthBilled = toMoneyNumber(monthlyBilledAgg._sum.totalAmount);
  const currentMonthCollected = toMoneyNumber(monthlyCollectedAgg._sum.amount);
  const collectionRatePercent =
    currentMonthBilled > 0
      ? Math.round((currentMonthCollected / currentMonthBilled) * 100)
      : 0;

  const pendingTotal = pendingBillsAgg._sum.totalAmount ?? new Prisma.Decimal(0);
  const pendingPaid = pendingBillsAgg._sum.paidAmount ?? new Prisma.Decimal(0);
  const totalPendingBalance = toMoneyNumber(pendingTotal.minus(pendingPaid));

  const recentPayments: RecentPaymentItem[] = recentPaymentsRows.map((p) => ({
    id: p.id,
    receiptNumber: p.receiptNumber,
    paidAt: p.paidAt.toISOString(),
    amount: toMoneyNumber(p.amount),
    paymentMethod: p.paymentMethod,
    referenceNumber: p.referenceNumber,
    subscriberName: p.subscriber.fullName,
    subscriberPppoe: p.subscriber.pppoeUsername,
    collectedByName: p.collectedBy.fullName,
  }));

  return {
    currencySymbol: companySetting?.currencySymbol ?? "PKR",
    ispName: companySetting?.ispName ?? "LvinX ISP Billing",
    billingMonth,
    activeSubscribers,
    suspendedSubscribers,
    disconnectedSubscribers,
    currentMonthBilled,
    currentMonthCollected,
    collectionRatePercent,
    totalPendingBalance,
    pendingBillsCount: pendingBillsAgg._count._all,
    todayCollected: toMoneyNumber(todayCollectedAgg._sum.amount),
    todayCashCollected: toMoneyNumber(todayCashAgg._sum.amount),
    todayUserCollected: toMoneyNumber(todayUserCollectedAgg._sum.amount),
    todayUserCashCollected: toMoneyNumber(todayUserCashAgg._sum.amount),
    recentPayments,
  };
}
