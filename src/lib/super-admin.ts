import {
  BillStatus,
  OrganizationStatus,
  Role,
  SubscriberStatus,
} from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import type {
  CurrencyRevenueTotal,
  OrganizationDetailData,
  OrganizationListItem,
  PlatformOverviewData,
} from "@/types";

function toNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Loads platform-wide KPIs and per-organization metrics for the Super Admin dashboard.
 */
export async function getPlatformOverview(): Promise<PlatformOverviewData> {
  await requireSuperAdmin();

  const [organizations, userCounts, subscriberCounts, billSums, paymentSums] =
    await Promise.all([
      prisma.organization.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          settings: {
            select: { currencySymbol: true },
          },
        },
      }),
      prisma.user.groupBy({
        by: ["organizationId", "role"],
        where: {
          organizationId: { not: null },
          role: { in: [Role.ADMIN, Role.CASHIER] },
        },
        _count: { _all: true },
      }),
      prisma.subscriber.groupBy({
        by: ["organizationId"],
        where: { isDeleted: false },
        _count: { _all: true },
      }),
      prisma.bill.groupBy({
        by: ["organizationId"],
        where: { status: { not: BillStatus.VOID } },
        _sum: { totalAmount: true },
      }),
      prisma.payment.groupBy({
        by: ["organizationId"],
        where: { isVoided: false },
        _sum: { amount: true },
      }),
    ]);

  const adminCountMap = new Map<string, number>();
  const cashierCountMap = new Map<string, number>();
  for (const row of userCounts) {
    if (!row.organizationId) continue;
    if (row.role === Role.ADMIN) {
      adminCountMap.set(row.organizationId, row._count._all);
    } else if (row.role === Role.CASHIER) {
      cashierCountMap.set(row.organizationId, row._count._all);
    }
  }

  const subscriberCountMap = new Map<string, number>();
  for (const row of subscriberCounts) {
    subscriberCountMap.set(row.organizationId, row._count._all);
  }

  const billedMap = new Map<string, number>();
  for (const row of billSums) {
    billedMap.set(row.organizationId, toNumber(row._sum.totalAmount));
  }

  const collectedMap = new Map<string, number>();
  for (const row of paymentSums) {
    collectedMap.set(row.organizationId, toNumber(row._sum.amount));
  }

  let activeOrganizations = 0;
  let totalSubscribers = 0;
  let totalRevenueCollected = 0;
  const revenueByCurrencyMap = new Map<string, number>();

  const items: OrganizationListItem[] = organizations.map((org) => {
    const subscriberCount = subscriberCountMap.get(org.id) ?? 0;
    const totalBilled = billedMap.get(org.id) ?? 0;
    const totalCollected = collectedMap.get(org.id) ?? 0;
    const currencySymbol = org.settings?.currencySymbol ?? "Rs.";

    if (org.status === OrganizationStatus.ACTIVE) {
      activeOrganizations += 1;
    }
    totalSubscribers += subscriberCount;
    totalRevenueCollected += totalCollected;

    if (totalCollected > 0) {
      revenueByCurrencyMap.set(
        currencySymbol,
        (revenueByCurrencyMap.get(currencySymbol) ?? 0) + totalCollected
      );
    }

    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      status: org.status,
      currencySymbol,
      adminCount: adminCountMap.get(org.id) ?? 0,
      cashierCount: cashierCountMap.get(org.id) ?? 0,
      subscriberCount,
      totalBilled,
      totalCollected,
      createdAt: org.createdAt.toISOString(),
    };
  });

  const revenueByCurrency: CurrencyRevenueTotal[] = Array.from(
    revenueByCurrencyMap.entries()
  )
    .map(([currencySymbol, amount]) => ({ currencySymbol, amount }))
    .sort((a, b) => b.amount - a.amount);

  return {
    kpis: {
      totalOrganizations: organizations.length,
      activeOrganizations,
      totalSubscribers,
      totalRevenueCollected,
      revenueByCurrency,
    },
    organizations: items,
  };
}

/**
 * Loads full organization profile, billing summary, and staff accounts for Super Admin inspection.
 */
export async function getOrganizationDetail(
  organizationId: string
): Promise<OrganizationDetailData | null> {
  await requireSuperAdmin();

  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: { settings: true },
  });

  if (!organization) {
    return null;
  }

  const [
    totalSubscribers,
    activeSubscribers,
    unpaidBills,
    paymentAggregate,
    users,
  ] = await Promise.all([
    prisma.subscriber.count({
      where: { organizationId, isDeleted: false },
    }),
    prisma.subscriber.count({
      where: {
        organizationId,
        isDeleted: false,
        status: SubscriberStatus.ACTIVE,
      },
    }),
    prisma.bill.findMany({
      where: {
        organizationId,
        status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] },
      },
      select: {
        totalAmount: true,
        paidAmount: true,
      },
    }),
    prisma.payment.aggregate({
      where: { organizationId, isVoided: false },
      _sum: { amount: true },
    }),
    prisma.user.findMany({
      where: {
        organizationId,
        role: { in: [Role.ADMIN, Role.CASHIER] },
      },
      orderBy: [{ role: "asc" }, { fullName: "asc" }],
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    }),
  ]);

  let unpaidAmount = 0;
  for (const bill of unpaidBills) {
    const remaining = toNumber(bill.totalAmount) - toNumber(bill.paidAmount);
    if (remaining > 0) {
      unpaidAmount += remaining;
    }
  }

  const currencySymbol = organization.settings?.currencySymbol ?? "Rs.";

  return {
    organization: {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      status: organization.status,
      createdAt: organization.createdAt.toISOString(),
      updatedAt: organization.updatedAt.toISOString(),
    },
    setting: organization.settings
      ? {
          id: organization.settings.id,
          ispName: organization.settings.ispName,
          phone: organization.settings.phone,
          address: organization.settings.address,
          currencySymbol: organization.settings.currencySymbol,
          receiptFooter: organization.settings.receiptFooter,
        }
      : null,
    summary: {
      totalSubscribers,
      activeSubscribers,
      unpaidBillsCount: unpaidBills.length,
      unpaidAmount,
      totalCollected: toNumber(paymentAggregate._sum.amount),
      currencySymbol,
    },
    users: users.map((user) => ({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    })),
  };
}
