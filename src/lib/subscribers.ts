import { BillStatus, Prisma, SubscriberStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  SelectOptionItem,
  SubscriberBillHistoryItem,
  SubscriberListItem,
  SubscriberPaymentHistoryItem,
  SubscriberProfileData,
} from "@/types";

export interface SubscriberFilters {
  search?: string;
  areaId?: string;
  packageId?: string;
  status?: SubscriberStatus | "ALL";
  page?: number;
  pageSize?: number;
}

export interface PaginatedSubscribersResult {
  items: SubscriberListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  currencySymbol: string;
}

function toMoneyNumber(value: Prisma.Decimal | null | undefined): number {
  if (!value) return 0;
  return Number(value.toFixed(2));
}

export function serializeSubscriberRow(
  sub: {
    id: string;
    fullName: string;
    phone: string;
    cnicOrNationalId: string | null;
    address: string | null;
    areaId: string;
    packageId: string;
    customPrice: Prisma.Decimal | null;
    pppoeUsername: string | null;
    macAddress: string | null;
    onuSerial: string | null;
    staticIp: string | null;
    status: SubscriberStatus;
    connectionDate: Date;
    notes: string | null;
    createdAt: Date;
    area: { name: string };
    package: { name: string; speedLabel: string; monthlyPrice: Prisma.Decimal };
  },
  outstandingBalance: number
): SubscriberListItem {
  const pkgPrice = toMoneyNumber(sub.package.monthlyPrice);
  const customPrice =
    sub.customPrice !== null ? toMoneyNumber(sub.customPrice) : null;

  return {
    id: sub.id,
    fullName: sub.fullName,
    phone: sub.phone,
    cnicOrNationalId: sub.cnicOrNationalId,
    address: sub.address,
    areaId: sub.areaId,
    areaName: sub.area.name,
    packageId: sub.packageId,
    packageName: sub.package.name,
    packageSpeedLabel: sub.package.speedLabel,
    packageMonthlyPrice: pkgPrice,
    customPrice,
    effectiveMonthlyPrice: customPrice ?? pkgPrice,
    pppoeUsername: sub.pppoeUsername,
    macAddress: sub.macAddress,
    onuSerial: sub.onuSerial,
    staticIp: sub.staticIp,
    status: sub.status,
    connectionDate: sub.connectionDate.toISOString(),
    notes: sub.notes,
    outstandingBalance,
    createdAt: sub.createdAt.toISOString(),
  };
}

export const ALLOWED_PAGE_SIZES = [25, 50, 100] as const;

export function normalizePageSize(value?: number): number {
  if (value && (ALLOWED_PAGE_SIZES as readonly number[]).includes(value)) {
    return value;
  }
  return 25;
}

/**
 * Fetches paginated subscribers matching search and Area/Package/Status filters,
 * along with each subscriber's outstanding balance from non-voided unpaid/partial bills.
 */
export async function getSubscribers(
  organizationId: string,
  filters: SubscriberFilters = {}
): Promise<PaginatedSubscribersResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = normalizePageSize(filters.pageSize);
  const search = filters.search?.trim();

  const where: Prisma.SubscriberWhereInput = {
    organizationId,
    isDeleted: false,
    ...(filters.areaId && filters.areaId !== "ALL"
      ? { areaId: filters.areaId }
      : {}),
    ...(filters.packageId && filters.packageId !== "ALL"
      ? { packageId: filters.packageId }
      : {}),
    ...(filters.status && filters.status !== "ALL"
      ? { status: filters.status }
      : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: "insensitive" } },
            { phone: { contains: search, mode: "insensitive" } },
            { pppoeUsername: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [totalCount, rows, setting] = await Promise.all([
    prisma.subscriber.count({ where }),
    prisma.subscriber.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { fullName: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        area: { select: { name: true } },
        package: { select: { name: true, speedLabel: true, monthlyPrice: true } },
        bills: {
          where: {
            organizationId,
            status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] },
          },
          select: {
            totalAmount: true,
            paidAmount: true,
          },
        },
      },
    }),
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true },
    }),
  ]);

  const items: SubscriberListItem[] = rows.map((row) => {
    let outstanding = new Prisma.Decimal(0);
    for (const bill of row.bills) {
      outstanding = outstanding.plus(bill.totalAmount.minus(bill.paidAmount));
    }
    return serializeSubscriberRow(row, toMoneyNumber(outstanding));
  });

  return {
    items,
    totalCount,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    currencySymbol: setting?.currencySymbol ?? "PKR",
  };
}

/**
 * Fetches complete subscriber profile, financial summary, billing history, and payment history.
 */
export async function getSubscriberProfile(
  organizationId: string,
  id: string
): Promise<SubscriberProfileData | null> {
  const [subscriber, setting] = await Promise.all([
    prisma.subscriber.findFirst({
      where: { id, organizationId, isDeleted: false },
      include: {
        area: { select: { name: true } },
        package: { select: { name: true, speedLabel: true, monthlyPrice: true } },
        bills: {
          where: { organizationId },
          orderBy: [{ createdAt: "desc" }],
        },
        payments: {
          where: { organizationId },
          orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
          include: {
            bill: { select: { billNumber: true } },
            collectedBy: { select: { fullName: true } },
          },
        },
      },
    }),
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true },
    }),
  ]);

  if (!subscriber) {
    return null;
  }

  const currencySymbol = setting?.currencySymbol ?? "PKR";

  let totalBilled = new Prisma.Decimal(0);
  let totalPaid = new Prisma.Decimal(0);
  let outstanding = new Prisma.Decimal(0);

  const bills: SubscriberBillHistoryItem[] = subscriber.bills.map((bill) => {
    const remaining =
      bill.status === BillStatus.VOID
        ? new Prisma.Decimal(0)
        : bill.totalAmount.minus(bill.paidAmount);

    if (bill.status !== BillStatus.VOID) {
      totalBilled = totalBilled.plus(bill.totalAmount);
      totalPaid = totalPaid.plus(bill.paidAmount);
      if (
        bill.status === BillStatus.UNPAID ||
        bill.status === BillStatus.PARTIAL
      ) {
        outstanding = outstanding.plus(remaining);
      }
    }

    return {
      id: bill.id,
      billNumber: bill.billNumber,
      billType: bill.billType,
      billingMonth: bill.billingMonth,
      description: bill.description,
      totalAmount: toMoneyNumber(bill.totalAmount),
      paidAmount: toMoneyNumber(bill.paidAmount),
      remainingBalance: toMoneyNumber(remaining),
      status: bill.status,
      dueDate: bill.dueDate.toISOString(),
      createdAt: bill.createdAt.toISOString(),
    };
  });

  const payments: SubscriberPaymentHistoryItem[] = subscriber.payments.map(
    (payment) => ({
      id: payment.id,
      receiptNumber: payment.receiptNumber,
      billNumber: payment.bill.billNumber,
      amount: toMoneyNumber(payment.amount),
      paymentMethod: payment.paymentMethod,
      referenceNumber: payment.referenceNumber,
      collectedByName: payment.collectedBy.fullName,
      isVoided: payment.isVoided,
      paidAt: payment.paidAt.toISOString(),
    })
  );

  const outstandingNumber = toMoneyNumber(outstanding);

  return {
    subscriber: serializeSubscriberRow(subscriber, outstandingNumber),
    currencySymbol,
    financialSummary: {
      totalBilled: toMoneyNumber(totalBilled),
      totalPaid: toMoneyNumber(totalPaid),
      outstandingBalance: outstandingNumber,
    },
    bills,
    payments,
  };
}

/**
 * Fetches Area and Package options for Subscriber filters and forms.
 */
export async function getSubscriberFormOptions(
  organizationId: string
): Promise<{
  areas: SelectOptionItem[];
  packages: SelectOptionItem[];
  currencySymbol: string;
}> {
  const [areas, packages, setting] = await Promise.all([
    prisma.area.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, isActive: true },
    }),
    prisma.package.findMany({
      where: { organizationId },
      orderBy: { monthlyPrice: "asc" },
      select: {
        id: true,
        name: true,
        speedLabel: true,
        monthlyPrice: true,
        isActive: true,
      },
    }),
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true },
    }),
  ]);

  const currencySymbol = setting?.currencySymbol ?? "PKR";

  return {
    areas: areas.map((a) => ({
      id: a.id,
      name: a.name,
      isActive: a.isActive,
    })),
    packages: packages.map((p) => ({
      id: p.id,
      name: p.name,
      subtitle: `${p.speedLabel} · ${currencySymbol} ${Number(p.monthlyPrice.toFixed(2)).toLocaleString("en-US")}`,
      isActive: p.isActive,
    })),
    currencySymbol,
  };
}
