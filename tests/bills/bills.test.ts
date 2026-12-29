import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BillStatus, BillType, Prisma, Role, SubscriberStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const mockAuth = vi.fn();

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import {
  createAdHocBill,
  generateBulkMonthlyBills,
  voidBill,
} from "@/actions/bills";
import { computePreviousBalanceForBill, getBills } from "@/lib/bills";

let testStartTime: Date;
let demoOrgId: string;
let demoOrgName: string;
const createdSubscriberIds: string[] = [];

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
  const testBills = await prisma.bill.findMany({
    where: { createdAt: { gte: testStartTime } },
    select: { id: true },
  });
  const testBillIds = testBills.map((b) => b.id);

  if (testBillIds.length > 0) {
    await prisma.payment.deleteMany({
      where: { billId: { in: testBillIds } },
    });
  }

  await prisma.bill.deleteMany({
    where: { createdAt: { gte: testStartTime } },
  });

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

describe("Phase 7 Billing Engine", () => {
  it("generates monthly bills idempotently for ACTIVE subscribers only and honors customPrice", async () => {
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

    const subActiveCustom = await prisma.subscriber.create({
      data: {
        organizationId: demoOrgId,
        fullName: "Phase7 Active Custom",
        phone: "03009990001",
        areaId: area.id,
        packageId: pkg.id,
        customPrice: new Prisma.Decimal("2750.00"),
        status: SubscriberStatus.ACTIVE,
      },
    });
    createdSubscriberIds.push(subActiveCustom.id);

    const subSuspended = await prisma.subscriber.create({
      data: {
        organizationId: demoOrgId,
        fullName: "Phase7 Suspended User",
        phone: "03009990002",
        areaId: area.id,
        packageId: pkg.id,
        status: SubscriberStatus.SUSPENDED,
      },
    });
    createdSubscriberIds.push(subSuspended.id);

    const activeCount = await prisma.subscriber.count({
      where: {
        organizationId: demoOrgId,
        status: SubscriberStatus.ACTIVE,
        isDeleted: false,
      },
    });

    setSessionUser(cashier);
    const firstRun = await generateBulkMonthlyBills({
      billingMonth: "2099-03",
      dueDate: "2099-03-10",
    });

    expect(firstRun.success).toBe(true);
    if (!firstRun.success) return;

    expect(firstRun.data.billingMonth).toBe("2099-03");
    expect(firstRun.data.createdCount).toBe(activeCount);
    expect(firstRun.data.skippedCount).toBe(0);

    const customBill = await prisma.bill.findFirst({
      where: {
        subscriberId: subActiveCustom.id,
        billingMonth: "2099-03",
        billType: BillType.MONTHLY,
      },
    });
    expect(customBill).not.toBeNull();
    expect(customBill?.billNumber).toMatch(/^INV-209903-\d{4}$/);
    expect(Number(customBill?.baseAmount)).toBe(2750);
    expect(Number(customBill?.totalAmount)).toBe(2750);

    const suspendedBill = await prisma.bill.findFirst({
      where: {
        subscriberId: subSuspended.id,
        billingMonth: "2099-03",
      },
    });
    expect(suspendedBill).toBeNull();

    // Re-running for the same month must be completely idempotent
    setSessionUser(admin);
    const secondRun = await generateBulkMonthlyBills({
      billingMonth: "2099-03",
      dueDate: "2099-03-10",
    });

    expect(secondRun.success).toBe(true);
    if (!secondRun.success) return;

    expect(secondRun.data.createdCount).toBe(0);
    expect(secondRun.data.skippedCount).toBe(activeCount);
  });

  it("carries forward consecutive-month arrears without double-counting and excludes VOID bills", async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.ADMIN, isActive: true },
    });
    const subActiveCustom = await prisma.subscriber.findFirstOrThrow({
      where: { organizationId: demoOrgId, phone: "03009990001" },
    });

    // Partially pay the 2099-03 bill (2750 - 1000 = 1750 remaining)
    const marchBill = await prisma.bill.findFirstOrThrow({
      where: {
        subscriberId: subActiveCustom.id,
        billingMonth: "2099-03",
      },
    });
    await prisma.bill.update({
      where: { id: marchBill.id },
      data: {
        paidAmount: new Prisma.Decimal("1000.00"),
        status: BillStatus.PARTIAL,
      },
    });

    setSessionUser(admin);
    const aprilGen = await generateBulkMonthlyBills({
      billingMonth: "2099-04",
      dueDate: "2099-04-10",
    });
    expect(aprilGen.success).toBe(true);

    const mayGen = await generateBulkMonthlyBills({
      billingMonth: "2099-05",
      dueDate: "2099-05-10",
    });
    expect(mayGen.success).toBe(true);

    const aprilResult = await getBills(demoOrgId, {
      search: "03009990001",
      billingMonth: "2099-04",
    });
    expect(aprilResult.items).toHaveLength(1);
    expect(aprilResult.items[0].totalAmount).toBe(2750);
    expect(aprilResult.items[0].previousBalance).toBe(1750);

    const mayResult = await getBills(demoOrgId, {
      search: "03009990001",
      billingMonth: "2099-05",
    });
    expect(mayResult.items).toHaveLength(1);
    expect(mayResult.items[0].totalAmount).toBe(2750);
    // 1750 (from 2099-03) + 2750 (from 2099-04) = 4500
    expect(mayResult.items[0].previousBalance).toBe(4500);

    // Pure calculation check excluding VOID prior bills
    const arrearsIgnoringVoid = computePreviousBalanceForBill(
      {
        id: "b-target",
        billNumber: "INV-209905-0001",
        billingMonth: "2099-05",
        status: BillStatus.UNPAID,
        totalAmount: new Prisma.Decimal("2750"),
        paidAmount: new Prisma.Decimal("0"),
        createdAt: new Date("2099-05-01T00:00:00Z"),
      },
      [
        {
          id: "b-void",
          billNumber: "INV-209902-0001",
          billingMonth: "2099-02",
          status: BillStatus.VOID,
          totalAmount: new Prisma.Decimal("9999"),
          paidAmount: new Prisma.Decimal("0"),
          createdAt: new Date("2099-02-01T00:00:00Z"),
        },
        {
          id: "b-open",
          billNumber: "INV-209904-0001",
          billingMonth: "2099-04",
          status: BillStatus.UNPAID,
          totalAmount: new Prisma.Decimal("2750"),
          paidAmount: new Prisma.Decimal("0"),
          createdAt: new Date("2099-04-01T00:00:00Z"),
        },
      ]
    );
    expect(arrearsIgnoringVoid).toBe(2750);
  });

  it("allows CASHIER and ADMIN to create ad-hoc bills with discount validation", async () => {
    const cashier = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.CASHIER, isActive: true },
    });
    const subSuspended = await prisma.subscriber.findFirstOrThrow({
      where: { organizationId: demoOrgId, phone: "03009990002" },
    });

    setSessionUser(cashier);

    const invalidDiscount = await createAdHocBill({
      subscriberId: subSuspended.id,
      billingMonth: "2099-03",
      description: "Invalid Discount Test",
      amount: 1000,
      discount: 1000,
      dueDate: "2099-03-15",
    });
    expect(invalidDiscount.success).toBe(false);

    const created = await createAdHocBill({
      subscriberId: subSuspended.id,
      billingMonth: "2099-03",
      description: "Fiber Router Replacement",
      amount: 1500,
      discount: 250,
      dueDate: "2099-03-15",
    });

    expect(created.success).toBe(true);
    if (!created.success) return;

    const bill = await prisma.bill.findUniqueOrThrow({
      where: { id: created.data.id },
    });
    expect(bill.billType).toBe(BillType.AD_HOC);
    expect(Number(bill.baseAmount)).toBe(1500);
    expect(Number(bill.discount)).toBe(250);
    expect(Number(bill.totalAmount)).toBe(1250);
    expect(bill.status).toBe(BillStatus.UNPAID);
  });

  it("enforces ADMIN-only voiding and blocks voiding bills with active payments", async () => {
    const cashier = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.CASHIER, isActive: true },
    });
    const admin = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.ADMIN, isActive: true },
    });
    const subActiveCustom = await prisma.subscriber.findFirstOrThrow({
      where: { organizationId: demoOrgId, phone: "03009990001" },
    });
    const subSuspended = await prisma.subscriber.findFirstOrThrow({
      where: { organizationId: demoOrgId, phone: "03009990002" },
    });

    const mayBill = await prisma.bill.findFirstOrThrow({
      where: {
        subscriberId: subActiveCustom.id,
        billingMonth: "2099-05",
      },
    });
    const adHocBill = await prisma.bill.findFirstOrThrow({
      where: {
        subscriberId: subSuspended.id,
        billType: BillType.AD_HOC,
      },
    });

    // CASHIER cannot void bills
    setSessionUser(cashier);
    const cashierVoid = await voidBill({
      billId: mayBill.id,
      reason: "Attempted void by cashier",
    });
    expect(cashierVoid.success).toBe(false);
    if (!cashierVoid.success) {
      expect(cashierVoid.error).toMatch(/forbidden|admin/i);
    }

    // Attach an active payment to adHocBill and confirm ADMIN cannot void it
    await prisma.payment.create({
      data: {
        organizationId: demoOrgId,
        receiptNumber: "RCP-209903-9999",
        billId: adHocBill.id,
        subscriberId: subSuspended.id,
        amount: new Prisma.Decimal("500.00"),
        paymentMethod: "CASH",
        collectedById: admin.id,
      },
    });

    setSessionUser(admin);
    const blockedVoid = await voidBill({
      billId: adHocBill.id,
      reason: "Should fail because payment exists",
    });
    expect(blockedVoid.success).toBe(false);
    if (!blockedVoid.success) {
      expect(blockedVoid.error).toMatch(/active payment/i);
    }

    // ADMIN can void unpaid mayBill
    const adminVoid = await voidBill({
      billId: mayBill.id,
      reason: "Duplicate test invoice voided by admin",
    });
    expect(adminVoid.success).toBe(true);

    const voidedRecord = await prisma.bill.findUniqueOrThrow({
      where: { id: mayBill.id },
    });
    expect(voidedRecord.status).toBe(BillStatus.VOID);
    expect(voidedRecord.voidReason).toBe(
      "Duplicate test invoice voided by admin"
    );
    expect(voidedRecord.voidedById).toBe(admin.id);
    expect(voidedRecord.voidedAt).not.toBeNull();
  });
});
