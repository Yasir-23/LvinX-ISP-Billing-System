import { BillStatus, PaymentMethod, Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizePageSize } from "@/lib/subscribers";
import type {
  PayableBillOption,
  PaymentListItem,
  PaymentReceiptData,
  SelectOptionItem,
} from "@/types";

export interface PaymentFilters {
  search?: string;
  method?: PaymentMethod | "ALL";
  collectedById?: string;
  status?: "ALL" | "ACTIVE" | "VOIDED";
  page?: number;
  pageSize?: number;
}

export interface PaginatedPaymentsResult {
  items: PaymentListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  currencySymbol: string;
  collectors: SelectOptionItem[];
  payableBills: PayableBillOption[];
}

function toMoneyNumber(value: Prisma.Decimal | null | undefined): number {
  if (!value) return 0;
  return Number(value.toFixed(2));
}

/**
 * Computes the next sequential receipt number suffix for `RCP-YYYYMM-XXXX`.
 */
export async function getNextReceiptSequence(
  tx: Prisma.TransactionClient,
  organizationId: string,
  yearMonthCompact: string
): Promise<number> {
  const prefix = `RCP-${yearMonthCompact}-`;
  const existing = await tx.payment.findMany({
    where: { organizationId, receiptNumber: { startsWith: prefix } },
    select: { receiptNumber: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const suffix = row.receiptNumber.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  return maxSeq + 1;
}

export function formatReceiptNumber(
  yearMonthCompact: string,
  sequence: number
): string {
  return `RCP-${yearMonthCompact}-${String(sequence).padStart(4, "0")}`;
}

/**
 * Fetches paginated payments with search/filters, collector options (including inactive),
 * and unpaid/partial payable bills for the Record Payment modal.
 */
export async function getPayments(
  organizationId: string,
  filters: PaymentFilters = {}
): Promise<PaginatedPaymentsResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = normalizePageSize(filters.pageSize);
  const search = filters.search?.trim();

  const where: Prisma.PaymentWhereInput = {
    organizationId,
    ...(filters.method && filters.method !== "ALL"
      ? { paymentMethod: filters.method }
      : {}),
    ...(filters.collectedById && filters.collectedById !== "ALL"
      ? { collectedById: filters.collectedById }
      : {}),
    ...(filters.status === "ACTIVE"
      ? { isVoided: false }
      : filters.status === "VOIDED"
        ? { isVoided: true }
        : {}),
    ...(search
      ? {
          OR: [
            { receiptNumber: { contains: search, mode: "insensitive" } },
            { bill: { billNumber: { contains: search, mode: "insensitive" } } },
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

  const [totalCount, rows, setting, staffRows, openBillRows] =
    await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        orderBy: [{ paidAt: "desc" }, { receiptNumber: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          bill: {
            select: {
              id: true,
              billNumber: true,
              status: true,
              billingMonth: true,
              description: true,
            },
          },
          subscriber: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              pppoeUsername: true,
              area: { select: { name: true } },
            },
          },
          collectedBy: {
            select: { id: true, fullName: true },
          },
        },
      }),
      prisma.companySetting.findUnique({
        where: { organizationId },
        select: { currencySymbol: true },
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
        where: {
          organizationId,
          status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] },
        },
        orderBy: [{ createdAt: "desc" }, { billNumber: "desc" }],
        select: {
          id: true,
          billNumber: true,
          subscriberId: true,
          billingMonth: true,
          description: true,
          totalAmount: true,
          paidAmount: true,
          status: true,
          subscriber: {
            select: {
              fullName: true,
              phone: true,
              pppoeUsername: true,
            },
          },
        },
      }),
    ]);

  const items: PaymentListItem[] = rows.map((p) => ({
    id: p.id,
    receiptNumber: p.receiptNumber,
    billId: p.bill.id,
    billNumber: p.bill.billNumber,
    billStatus: p.bill.status,
    billingMonth: p.bill.billingMonth,
    billDescription: p.bill.description,
    subscriberId: p.subscriber.id,
    subscriberName: p.subscriber.fullName,
    subscriberPhone: p.subscriber.phone,
    subscriberPppoe: p.subscriber.pppoeUsername,
    areaName: p.subscriber.area.name,
    amount: toMoneyNumber(p.amount),
    paymentMethod: p.paymentMethod,
    referenceNumber: p.referenceNumber,
    notes: p.notes,
    collectedById: p.collectedBy.id,
    collectedByName: p.collectedBy.fullName,
    isVoided: p.isVoided,
    voidReason: p.voidReason,
    voidedAt: p.voidedAt ? p.voidedAt.toISOString() : null,
    paidAt: p.paidAt.toISOString(),
  }));

  const payableBills: PayableBillOption[] = openBillRows
    .map((b) => {
      const remaining = b.totalAmount.minus(b.paidAmount);
      return {
        id: b.id,
        billNumber: b.billNumber,
        subscriberId: b.subscriberId,
        subscriberName: b.subscriber.fullName,
        subscriberPhone: b.subscriber.phone,
        subscriberPppoe: b.subscriber.pppoeUsername,
        billingMonth: b.billingMonth,
        description: b.description,
        totalAmount: toMoneyNumber(b.totalAmount),
        paidAmount: toMoneyNumber(b.paidAmount),
        remainingBalance: toMoneyNumber(remaining),
        status: b.status as "UNPAID" | "PARTIAL",
      };
    })
    .filter((b) => b.remainingBalance > 0);

  return {
    items,
    totalCount,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    currencySymbol: setting?.currencySymbol ?? "PKR",
    collectors: staffRows.map((u) => ({
      id: u.id,
      name: u.fullName,
      subtitle: u.role,
      isActive: u.isActive,
    })),
    payableBills,
  };
}

/**
 * Fetches full receipt data for printable receipt rendering.
 */
export async function getPaymentReceipt(
  paymentId: string,
  options: { organizationId?: string | null; isSuperAdmin?: boolean } = {}
): Promise<PaymentReceiptData | null> {
  if (!options.isSuperAdmin && !options.organizationId) {
    return null;
  }

  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      ...(options.isSuperAdmin
        ? {}
        : { organizationId: options.organizationId! }),
    },
    include: {
      collectedBy: { select: { fullName: true } },
      subscriber: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          pppoeUsername: true,
          area: { select: { name: true } },
          package: { select: { name: true, speedLabel: true } },
        },
      },
      bill: {
        select: {
          id: true,
          billNumber: true,
          billType: true,
          billingMonth: true,
          description: true,
          baseAmount: true,
          extraCharges: true,
          discount: true,
          totalAmount: true,
          paidAmount: true,
          status: true,
        },
      },
    },
  });

  if (!payment) return null;

  const setting = await prisma.companySetting.findUnique({
    where: { organizationId: payment.organizationId },
  });

  const remaining =
    payment.bill.status === BillStatus.VOID
      ? new Prisma.Decimal(0)
      : payment.bill.totalAmount.minus(payment.bill.paidAmount);

  return {
    company: {
      ispName: setting?.ispName ?? "My ISP Network",
      phone: setting?.phone ?? null,
      address: setting?.address ?? null,
      currencySymbol: setting?.currencySymbol ?? "PKR",
      receiptFooter:
        setting?.receiptFooter ?? "Thank you for your payment!",
    },
    payment: {
      id: payment.id,
      receiptNumber: payment.receiptNumber,
      amount: toMoneyNumber(payment.amount),
      paymentMethod: payment.paymentMethod,
      referenceNumber: payment.referenceNumber,
      notes: payment.notes,
      paidAt: payment.paidAt.toISOString(),
      collectedByName: payment.collectedBy.fullName,
      isVoided: payment.isVoided,
      voidReason: payment.voidReason,
      voidedAt: payment.voidedAt ? payment.voidedAt.toISOString() : null,
    },
    subscriber: {
      id: payment.subscriber.id,
      fullName: payment.subscriber.fullName,
      phone: payment.subscriber.phone,
      pppoeUsername: payment.subscriber.pppoeUsername,
      areaName: payment.subscriber.area.name,
      packageName: payment.subscriber.package.name,
      packageSpeedLabel: payment.subscriber.package.speedLabel,
    },
    bill: {
      id: payment.bill.id,
      billNumber: payment.bill.billNumber,
      billType: payment.bill.billType,
      billingMonth: payment.bill.billingMonth,
      description: payment.bill.description,
      baseAmount: toMoneyNumber(payment.bill.baseAmount),
      extraCharges: toMoneyNumber(payment.bill.extraCharges),
      discount: toMoneyNumber(payment.bill.discount),
      totalAmount: toMoneyNumber(payment.bill.totalAmount),
      paidAmount: toMoneyNumber(payment.bill.paidAmount),
      remainingBalance: toMoneyNumber(remaining),
      status: payment.bill.status,
    },
  };
}
