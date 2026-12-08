import { afterAll, describe, expect, it } from "vitest";
import { BillStatus, BillType, PaymentMethod, Prisma } from "@prisma/client";
import { getDashboardKpis } from "@/lib/dashboard";
import { prisma } from "@/lib/prisma";

const createdPaymentIds: string[] = [];
const createdBillIds: string[] = [];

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
  await prisma.$disconnect();
});

describe("getDashboardKpis()", () => {
  it("returns accurate baseline KPIs for seeded subscribers when no bills or payments exist", async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });

    const [expectedActive, expectedSuspended, expectedDisconnected] =
      await Promise.all([
        prisma.subscriber.count({
          where: { isDeleted: false, status: "ACTIVE" },
        }),
        prisma.subscriber.count({
          where: { isDeleted: false, status: "SUSPENDED" },
        }),
        prisma.subscriber.count({
          where: { isDeleted: false, status: "DISCONNECTED" },
        }),
      ]);

    const kpis = await getDashboardKpis(admin.id);

    expect(kpis.currencySymbol).toBeTruthy();
    expect(kpis.activeSubscribers).toBe(expectedActive);
    expect(kpis.suspendedSubscribers).toBe(expectedSuspended);
    expect(kpis.disconnectedSubscribers).toBe(expectedDisconnected);
    expect(kpis.currentMonthBilled).toBe(0);
    expect(kpis.currentMonthCollected).toBe(0);
    expect(kpis.collectionRatePercent).toBe(0);
    expect(kpis.totalPendingBalance).toBe(0);
    expect(kpis.pendingBillsCount).toBe(0);
    expect(kpis.todayCollected).toBe(0);
    expect(kpis.todayCashCollected).toBe(0);
    expect(kpis.todayUserCollected).toBe(0);
    expect(kpis.recentPayments).toEqual([]);
  });

  it("correctly aggregates billed, collected, pending, and collector-specific today totals", async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });
    const cashier = await prisma.user.findUniqueOrThrow({
      where: { email: "ejaz@isp.local" },
    });
    const subscribers = await prisma.subscriber.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: "asc" },
      take: 2,
    });
    expect(subscribers.length).toBeGreaterThanOrEqual(2);

    const now = new Date();
    const billingMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    // Bill 1: 3000.00, paid 2000.00 CASH by Cashier (1000.00 pending)
    const bill1 = await prisma.bill.create({
      data: {
        billNumber: `INV-KPI-${Date.now()}-1`,
        subscriberId: subscribers[0].id,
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
        billNumber: `INV-KPI-${Date.now()}-2`,
        subscriberId: subscribers[1].id,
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
        billNumber: `INV-KPI-${Date.now()}-3`,
        subscriberId: subscribers[0].id,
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
        receiptNumber: `RCP-KPI-${Date.now()}-1`,
        billId: bill1.id,
        subscriberId: subscribers[0].id,
        amount: new Prisma.Decimal("2000.00"),
        paymentMethod: PaymentMethod.CASH,
        collectedById: cashier.id,
        paidAt: now,
      },
    });
    createdPaymentIds.push(pay1.id);

    // Payment 2: 500.00 BANK_TRANSFER collected by Admin today (against an ad-hoc bill or same bill for test)
    const adHocBill = await prisma.bill.create({
      data: {
        billNumber: `INV-KPI-${Date.now()}-4`,
        subscriberId: subscribers[1].id,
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
        receiptNumber: `RCP-KPI-${Date.now()}-2`,
        billId: adHocBill.id,
        subscriberId: subscribers[1].id,
        amount: new Prisma.Decimal("500.00"),
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        referenceNumber: "TRX-999",
        collectedById: admin.id,
        paidAt: now,
      },
    });
    createdPaymentIds.push(pay2.id);

    // Check KPIs from Cashier's perspective
    const cashierKpis = await getDashboardKpis(cashier.id, now);
    expect(cashierKpis.currentMonthBilled).toBe(5000); // 3000 + 1500 + 500 (void excluded)
    expect(cashierKpis.currentMonthCollected).toBe(2500); // 2000 + 500
    expect(cashierKpis.collectionRatePercent).toBe(50);
    expect(cashierKpis.totalPendingBalance).toBe(2500); // (3000 - 2000) + 1500
    expect(cashierKpis.pendingBillsCount).toBe(2);
    expect(cashierKpis.todayCollected).toBe(2500);
    expect(cashierKpis.todayCashCollected).toBe(2000);
    expect(cashierKpis.todayUserCollected).toBe(2000);
    expect(cashierKpis.todayUserCashCollected).toBe(2000);
    expect(cashierKpis.recentPayments.length).toBe(2);
    expect(cashierKpis.recentPayments[0].collectedByName).toBeTruthy();

    // Check KPIs from Admin's perspective
    const adminKpis = await getDashboardKpis(admin.id, now);
    expect(adminKpis.todayUserCollected).toBe(500);
    expect(adminKpis.todayUserCashCollected).toBe(0);
  });
});
