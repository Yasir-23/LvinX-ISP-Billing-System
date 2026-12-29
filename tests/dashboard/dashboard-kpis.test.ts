import { afterAll, describe, expect, it } from "vitest";
import {
  BillStatus,
  BillType,
  PaymentMethod,
  Prisma,
  SubscriberStatus,
} from "@prisma/client";
import { getDashboardKpis } from "@/lib/dashboard";
import { prisma } from "@/lib/prisma";

const createdPaymentIds: string[] = [];
const createdBillIds: string[] = [];
const createdSubscriberIds: string[] = [];

afterAll(async () => {
  if (createdPaymentIds.length > 0) {
    await prisma.payment.deleteMany({
      where: { id: { in: createdPaymentIds } },
    });
  }
  if (createdBillIds.length > 0) {
    await prisma.bill.deleteMany({
      where: { id: { in: createdBillIds } },
    });
  }
  if (createdSubscriberIds.length > 0) {
    await prisma.subscriber.deleteMany({
      where: { id: { in: createdSubscriberIds } },
    });
  }
  await prisma.$disconnect();
});

describe("getDashboardKpis()", () => {
  it("returns accurate baseline KPIs matching live database state", async () => {
    const demoOrg = await prisma.organization.findUniqueOrThrow({
      where: { slug: "demo-isp" },
    });
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });

    const now = new Date();
    const billingMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    const [
      expectedActive,
      expectedSuspended,
      expectedDisconnected,
      currentMonthBills,
      openBills,
    ] = await Promise.all([
      prisma.subscriber.count({
        where: {
          organizationId: demoOrg.id,
          isDeleted: false,
          status: "ACTIVE",
        },
      }),
      prisma.subscriber.count({
        where: {
          organizationId: demoOrg.id,
          isDeleted: false,
          status: "SUSPENDED",
        },
      }),
      prisma.subscriber.count({
        where: {
          organizationId: demoOrg.id,
          isDeleted: false,
          status: "DISCONNECTED",
        },
      }),
      prisma.bill.aggregate({
        where: {
          organizationId: demoOrg.id,
          billingMonth,
          status: { not: BillStatus.VOID },
        },
        _sum: { totalAmount: true },
      }),
      prisma.bill.findMany({
        where: {
          organizationId: demoOrg.id,
          status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] },
        },
        select: { totalAmount: true, paidAmount: true },
      }),
    ]);

    const expectedBilled = Number(
      (currentMonthBills._sum.totalAmount ?? new Prisma.Decimal(0)).toFixed(2)
    );
    const expectedPending = Number(
      openBills
        .reduce(
          (sum, b) => sum.plus(b.totalAmount.minus(b.paidAmount)),
          new Prisma.Decimal(0)
        )
        .toFixed(2)
    );

    const kpis = await getDashboardKpis(demoOrg.id, admin.id, now);

    expect(kpis.currencySymbol).toBeTruthy();
    expect(kpis.activeSubscribers).toBe(expectedActive);
    expect(kpis.suspendedSubscribers).toBe(expectedSuspended);
    expect(kpis.disconnectedSubscribers).toBe(expectedDisconnected);
    expect(kpis.currentMonthBilled).toBe(expectedBilled);
    expect(kpis.totalPendingBalance).toBe(expectedPending);
    expect(kpis.pendingBillsCount).toBe(openBills.length);
  });

  it("correctly aggregates billed, collected, pending, and collector-specific today totals", async () => {
    const demoOrg = await prisma.organization.findUniqueOrThrow({
      where: { slug: "demo-isp" },
    });
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });
    const cashier = await prisma.user.findUniqueOrThrow({
      where: { email: "ejaz@isp.local" },
    });
    const area = await prisma.area.findFirstOrThrow({
      where: { organizationId: demoOrg.id, isActive: true },
    });
    const pkg = await prisma.package.findFirstOrThrow({
      where: { organizationId: demoOrg.id, isActive: true },
    });

    const sub1 = await prisma.subscriber.create({
      data: {
        organizationId: demoOrg.id,
        fullName: "KPI Temp Sub 1",
        phone: `0399000${Date.now().toString().slice(-4)}`,
        areaId: area.id,
        packageId: pkg.id,
        status: SubscriberStatus.ACTIVE,
      },
    });
    createdSubscriberIds.push(sub1.id);

    const sub2 = await prisma.subscriber.create({
      data: {
        organizationId: demoOrg.id,
        fullName: "KPI Temp Sub 2",
        phone: `0398000${Date.now().toString().slice(-4)}`,
        areaId: area.id,
        packageId: pkg.id,
        status: SubscriberStatus.ACTIVE,
      },
    });
    createdSubscriberIds.push(sub2.id);

    const now = new Date();
    const billingMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    const baselineCashier = await getDashboardKpis(demoOrg.id, cashier.id, now);
    const baselineAdmin = await getDashboardKpis(demoOrg.id, admin.id, now);

    // Bill 1: 3000.00, paid 2000.00 CASH by Cashier (1000.00 pending)
    const bill1 = await prisma.bill.create({
      data: {
        organizationId: demoOrg.id,
        billNumber: `INV-KPI-${Date.now()}-1`,
        subscriberId: sub1.id,
        billType: BillType.MONTHLY,
        billingMonth,
        description: "KPI Test Monthly Bill 1",
        baseAmount: new Prisma.Decimal("3000.00"),
        totalAmount: new Prisma.Decimal("3000.00"),
        paidAmount: new Prisma.Decimal("2000.00"),
        status: BillStatus.PARTIAL,
        dueDate: now,
        createdById: admin.id,
      },
    });
    createdBillIds.push(bill1.id);

    // Bill 2: 1500.00, unpaid (1500.00 pending)
    const bill2 = await prisma.bill.create({
      data: {
        organizationId: demoOrg.id,
        billNumber: `INV-KPI-${Date.now()}-2`,
        subscriberId: sub2.id,
        billType: BillType.MONTHLY,
        billingMonth,
        description: "KPI Test Monthly Bill 2",
        baseAmount: new Prisma.Decimal("1500.00"),
        totalAmount: new Prisma.Decimal("1500.00"),
        paidAmount: new Prisma.Decimal("0.00"),
        status: BillStatus.UNPAID,
        dueDate: now,
        createdById: admin.id,
      },
    });
    createdBillIds.push(bill2.id);

    // Bill 3 (VOID): 5000.00 — must be excluded from billed and pending
    const voidBill = await prisma.bill.create({
      data: {
        organizationId: demoOrg.id,
        billNumber: `INV-KPI-${Date.now()}-3`,
        subscriberId: sub1.id,
        billType: BillType.AD_HOC,
        billingMonth,
        description: "KPI Test Void Bill",
        baseAmount: new Prisma.Decimal("5000.00"),
        totalAmount: new Prisma.Decimal("5000.00"),
        paidAmount: new Prisma.Decimal("0.00"),
        status: BillStatus.VOID,
        voidReason: "KPI test exclusion",
        voidedById: admin.id,
        voidedAt: now,
        dueDate: now,
        createdById: admin.id,
      },
    });
    createdBillIds.push(voidBill.id);

    // Payment 1: 2000.00 CASH collected by Cashier today
    const pay1 = await prisma.payment.create({
      data: {
        organizationId: demoOrg.id,
        receiptNumber: `RCP-KPI-${Date.now()}-1`,
        billId: bill1.id,
        subscriberId: sub1.id,
        amount: new Prisma.Decimal("2000.00"),
        paymentMethod: PaymentMethod.CASH,
        collectedById: cashier.id,
        paidAt: now,
      },
    });
    createdPaymentIds.push(pay1.id);

    // Payment 2: 500.00 BANK_TRANSFER collected by Admin today
    const adHocBill = await prisma.bill.create({
      data: {
        organizationId: demoOrg.id,
        billNumber: `INV-KPI-${Date.now()}-4`,
        subscriberId: sub2.id,
        billType: BillType.AD_HOC,
        billingMonth,
        description: "KPI Test Ad-Hoc Paid",
        baseAmount: new Prisma.Decimal("500.00"),
        totalAmount: new Prisma.Decimal("500.00"),
        paidAmount: new Prisma.Decimal("500.00"),
        status: BillStatus.PAID,
        dueDate: now,
        createdById: admin.id,
      },
    });
    createdBillIds.push(adHocBill.id);

    const pay2 = await prisma.payment.create({
      data: {
        organizationId: demoOrg.id,
        receiptNumber: `RCP-KPI-${Date.now()}-2`,
        billId: adHocBill.id,
        subscriberId: sub2.id,
        amount: new Prisma.Decimal("500.00"),
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        referenceNumber: "TRX-999",
        collectedById: admin.id,
        paidAt: now,
      },
    });
    createdPaymentIds.push(pay2.id);

    // Check KPIs delta from Cashier's perspective
    const cashierKpis = await getDashboardKpis(demoOrg.id, cashier.id, now);
    expect(cashierKpis.currentMonthBilled).toBe(
      baselineCashier.currentMonthBilled + 5000
    );
    expect(cashierKpis.currentMonthCollected).toBe(
      baselineCashier.currentMonthCollected + 2500
    );
    expect(cashierKpis.totalPendingBalance).toBe(
      baselineCashier.totalPendingBalance + 2500
    );
    expect(cashierKpis.pendingBillsCount).toBe(
      baselineCashier.pendingBillsCount + 2
    );
    expect(cashierKpis.todayCollected).toBe(baselineCashier.todayCollected + 2500);
    expect(cashierKpis.todayCashCollected).toBe(
      baselineCashier.todayCashCollected + 2000
    );
    expect(cashierKpis.todayUserCollected).toBe(
      baselineCashier.todayUserCollected + 2000
    );
    expect(cashierKpis.todayUserCashCollected).toBe(
      baselineCashier.todayUserCashCollected + 2000
    );
    expect(
      cashierKpis.recentPayments.some((p) => p.id === pay1.id)
    ).toBe(true);
    expect(
      cashierKpis.recentPayments.some((p) => p.id === pay2.id)
    ).toBe(true);

    // Check KPIs delta from Admin's perspective
    const adminKpis = await getDashboardKpis(demoOrg.id, admin.id, now);
    expect(adminKpis.todayUserCollected).toBe(
      baselineAdmin.todayUserCollected + 500
    );
    expect(adminKpis.todayUserCashCollected).toBe(
      baselineAdmin.todayUserCashCollected
    );
  });
});
