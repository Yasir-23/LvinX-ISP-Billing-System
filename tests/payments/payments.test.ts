import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BillStatus,
  BillType,
  PaymentMethod,
  Prisma,
  Role,
  SubscriberStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";

const mockAuth = vi.fn();

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import { recordPayment, voidPayment } from "@/actions/payments";
import { getPaymentReceipt, getPayments } from "@/lib/payments";

let testStartTime: Date;
let demoOrgId: string;
let demoOrgName: string;
const createdSubscriberIds: string[] = [];
const createdBillIds: string[] = [];

function setSessionUser(user: {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: Role;
  organizationId: string | null;
}) {
  mockAuth.mockResolvedValue({
    user: {
      id: user.id,
      name: user.fullName,
      email: user.email ?? "",
      phone: user.phone,
      role: user.role,
      organizationId: user.organizationId,
      organizationName: demoOrgName,
    },
  });
}

beforeAll(async () => {
  testStartTime = new Date();
  const demoOrg = await prisma.organization.findUniqueOrThrow({
    where: { slug: "demo-isp" },
  });
  demoOrgId = demoOrg.id;
  demoOrgName = demoOrg.name;
});

afterAll(async () => {
  await prisma.payment.deleteMany({
    where: { createdAt: { gte: testStartTime } },
  });

  if (createdBillIds.length > 0) {
    await prisma.bill.deleteMany({
      where: { id: { in: createdBillIds } },
    });
  } else {
    await prisma.bill.deleteMany({
      where: { createdAt: { gte: testStartTime } },
    });
  }

  await prisma.auditLog.deleteMany({
    where: { createdAt: { gte: testStartTime } },
  });

  if (createdSubscriberIds.length > 0) {
    await prisma.subscriber.deleteMany({
      where: { id: { in: createdSubscriberIds } },
    });
  }

  await prisma.$disconnect();
});

describe("Phase 8 Payments, Receipts & Voiding", () => {
  it("records full payment UNPAID -> PAID and attributes collectedById for CASHIER and ADMIN", async () => {
    const cashier = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.CASHIER, isActive: true },
    });
    const admin = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.ADMIN, isActive: true },
    });
    const area = await prisma.area.findFirstOrThrow({
      where: { organizationId: demoOrgId, isActive: true },
    });
    const pkg = await prisma.package.findFirstOrThrow({
      where: { organizationId: demoOrgId, isActive: true },
    });

    const sub = await prisma.subscriber.create({
      data: {
        organizationId: demoOrgId,
        fullName: "Phase8 Payment Test Sub",
        phone: "03008881111",
        areaId: area.id,
        packageId: pkg.id,
        status: SubscriberStatus.ACTIVE,
      },
    });
    createdSubscriberIds.push(sub.id);

    const bill1 = await prisma.bill.create({
      data: {
        organizationId: demoOrgId,
        billNumber: "INV-209906-0001",
        subscriberId: sub.id,
        billType: BillType.MONTHLY,
        billingMonth: "2099-06",
        description: "Monthly June 2099",
        baseAmount: new Prisma.Decimal("2000.00"),
        totalAmount: new Prisma.Decimal("2000.00"),
        status: BillStatus.UNPAID,
        dueDate: new Date("2099-06-10T12:00:00Z"),
        createdById: admin.id,
      },
    });
    createdBillIds.push(bill1.id);

    const bill2 = await prisma.bill.create({
      data: {
        organizationId: demoOrgId,
        billNumber: "INV-209907-0001",
        subscriberId: sub.id,
        billType: BillType.MONTHLY,
        billingMonth: "2099-07",
        description: "Monthly July 2099",
        baseAmount: new Prisma.Decimal("1500.00"),
        totalAmount: new Prisma.Decimal("1500.00"),
        status: BillStatus.UNPAID,
        dueDate: new Date("2099-07-10T12:00:00Z"),
        createdById: admin.id,
      },
    });
    createdBillIds.push(bill2.id);

    setSessionUser(cashier);
    const cashierPayment = await recordPayment({
      billId: bill1.id,
      amount: 2000,
      method: PaymentMethod.CASH,
    });
    expect(cashierPayment.success).toBe(true);
    if (!cashierPayment.success) return;

    expect(cashierPayment.data.receiptNumber).toMatch(/^RCP-\d{6}-\d{4}$/);
    expect(cashierPayment.data.newStatus).toBe(BillStatus.PAID);
    expect(cashierPayment.data.remainingBalance).toBe(0);

    const dbPay1 = await prisma.payment.findUniqueOrThrow({
      where: { id: cashierPayment.data.id },
    });
    expect(dbPay1.collectedById).toBe(cashier.id);

    setSessionUser(admin);
    const adminPayment = await recordPayment({
      billId: bill2.id,
      amount: 1500,
      method: PaymentMethod.BANK_TRANSFER,
      referenceNumber: "TRX-12345",
    });
    expect(adminPayment.success).toBe(true);
    if (!adminPayment.success) return;

    const dbPay2 = await prisma.payment.findUniqueOrThrow({
      where: { id: adminPayment.data.id },
    });
    expect(dbPay2.collectedById).toBe(admin.id);

    const receipt = await getPaymentReceipt(adminPayment.data.id, {
      organizationId: demoOrgId,
    });
    expect(receipt).not.toBeNull();
    expect(receipt?.payment.collectedByName).toBe(admin.fullName);
    expect(receipt?.bill.status).toBe(BillStatus.PAID);
    expect(receipt?.bill.remainingBalance).toBe(0);
  });

  it("handles partial payments UNPAID -> PARTIAL -> PAID and rejects overpayment and VOID bills", async () => {
    const cashier = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.CASHIER, isActive: true },
    });
    const admin = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.ADMIN, isActive: true },
    });
    const sub = await prisma.subscriber.findFirstOrThrow({
      where: { organizationId: demoOrgId, phone: "03008881111" },
    });

    const partialBill = await prisma.bill.create({
      data: {
        organizationId: demoOrgId,
        billNumber: "INV-209908-0001",
        subscriberId: sub.id,
        billType: BillType.AD_HOC,
        description: "Install Fee",
        baseAmount: new Prisma.Decimal("3000.00"),
        totalAmount: new Prisma.Decimal("3000.00"),
        status: BillStatus.UNPAID,
        dueDate: new Date("2099-08-10T12:00:00Z"),
        createdById: admin.id,
      },
    });
    createdBillIds.push(partialBill.id);

    const voidBillRecord = await prisma.bill.create({
      data: {
        organizationId: demoOrgId,
        billNumber: "INV-209908-0002",
        subscriberId: sub.id,
        billType: BillType.AD_HOC,
        description: "Voided Fee",
        baseAmount: new Prisma.Decimal("1000.00"),
        totalAmount: new Prisma.Decimal("1000.00"),
        status: BillStatus.VOID,
        voidReason: "Test void",
        voidedById: admin.id,
        voidedAt: new Date(),
        dueDate: new Date("2099-08-10T12:00:00Z"),
        createdById: admin.id,
      },
    });
    createdBillIds.push(voidBillRecord.id);

    setSessionUser(cashier);

    // Reject paying VOID bill
    const voidAttempt = await recordPayment({
      billId: voidBillRecord.id,
      amount: 500,
      method: PaymentMethod.CASH,
    });
    expect(voidAttempt.success).toBe(false);

    // Reject overpayment
    const overpayAttempt = await recordPayment({
      billId: partialBill.id,
      amount: 3500,
      method: PaymentMethod.CASH,
    });
    expect(overpayAttempt.success).toBe(false);

    // First partial payment: 1200 of 3000 -> PARTIAL
    const firstPart = await recordPayment({
      billId: partialBill.id,
      amount: 1200,
      method: PaymentMethod.MOBILE_WALLET,
      referenceNumber: "EP-7788",
    });
    expect(firstPart.success).toBe(true);
    if (!firstPart.success) return;
    expect(firstPart.data.newStatus).toBe(BillStatus.PARTIAL);
    expect(firstPart.data.remainingBalance).toBe(1800);

    // Overpaying remaining 1800 rejected
    const secondOverpay = await recordPayment({
      billId: partialBill.id,
      amount: 1801,
      method: PaymentMethod.CASH,
    });
    expect(secondOverpay.success).toBe(false);

    // Final payment: 1800 -> PAID
    const secondPart = await recordPayment({
      billId: partialBill.id,
      amount: 1800,
      method: PaymentMethod.CASH,
    });
    expect(secondPart.success).toBe(true);
    if (!secondPart.success) return;
    expect(secondPart.data.newStatus).toBe(BillStatus.PAID);
    expect(secondPart.data.remainingBalance).toBe(0);
  });

  it("blocks voidPayment for CASHIER, allows ADMIN voiding, and reverts bill status accurately", async () => {
    const cashier = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.CASHIER, isActive: true },
    });
    const admin = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.ADMIN, isActive: true },
    });

    const partialBill = await prisma.bill.findUniqueOrThrow({
      where: {
        organizationId_billNumber: {
          organizationId: demoOrgId,
          billNumber: "INV-209908-0001",
        },
      },
    });

    const activePayments = await prisma.payment.findMany({
      where: { billId: partialBill.id, isVoided: false },
      orderBy: { amount: "asc" },
    });
    expect(activePayments).toHaveLength(2);
    const payment1200 = activePayments[0];
    const payment1800 = activePayments[1];

    // CASHIER cannot void payment
    setSessionUser(cashier);
    const cashierVoid = await voidPayment({
      paymentId: payment1800.id,
      reason: "Cashier cannot void",
    });
    expect(cashierVoid.success).toBe(false);

    // ADMIN voids the 1800 payment -> bill reverts from PAID to PARTIAL (1200 paid)
    setSessionUser(admin);
    const adminVoidFirst = await voidPayment({
      paymentId: payment1800.id,
      reason: "Customer cheque bounced",
    });
    expect(adminVoidFirst.success).toBe(true);
    if (!adminVoidFirst.success) return;
    expect(adminVoidFirst.data.billStatus).toBe(BillStatus.PARTIAL);

    const afterFirstVoid = await prisma.bill.findUniqueOrThrow({
      where: { id: partialBill.id },
    });
    expect(Number(afterFirstVoid.paidAmount)).toBe(1200);
    expect(afterFirstVoid.status).toBe(BillStatus.PARTIAL);

    // ADMIN voids remaining 1200 payment -> bill reverts from PARTIAL to UNPAID (0 paid)
    const adminVoidSecond = await voidPayment({
      paymentId: payment1200.id,
      reason: "Duplicate entry reversal",
    });
    expect(adminVoidSecond.success).toBe(true);
    if (!adminVoidSecond.success) return;
    expect(adminVoidSecond.data.billStatus).toBe(BillStatus.UNPAID);

    const afterSecondVoid = await prisma.bill.findUniqueOrThrow({
      where: { id: partialBill.id },
    });
    expect(Number(afterSecondVoid.paidAmount)).toBe(0);
    expect(afterSecondVoid.status).toBe(BillStatus.UNPAID);

    // Verify getPayments filters work cleanly
    const voidedList = await getPayments(demoOrgId, {
      search: "03008881111",
      status: "VOIDED",
    });
    expect(voidedList.items.length).toBeGreaterThanOrEqual(2);
    expect(voidedList.items.every((p) => p.isVoided)).toBe(true);
  });
});
