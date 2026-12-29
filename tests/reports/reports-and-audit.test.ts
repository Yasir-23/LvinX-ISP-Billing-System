import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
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

import { GET as exportReportsGet } from "@/app/api/reports/export/route";
import { getAuditLogs } from "@/lib/audit-logs";
import { buildCsvString, escapeCsvCell } from "@/lib/csv";
import {
  getCollectionReport,
  getDefaultersReport,
  getMonthlyBillingSummary,
} from "@/lib/reports";

let testStartTime: Date;
let demoOrgId: string;
let demoOrgName: string;
const createdSubscriberIds: string[] = [];
const createdBillIds: string[] = [];
const createdPaymentIds: string[] = [];

function setSessionUser(
  user: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    role: Role;
    organizationId: string | null;
  } | null
) {
  if (!user) {
    mockAuth.mockResolvedValue(null);
    return;
  }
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

describe("Phase 9 Reports, CSV Export & Audit Logs", () => {
  it("computes accurate Collection, Defaulters, and Monthly Summary reports excluding voided bills and payments", async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.ADMIN, isActive: true },
    });
    const cashier = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.CASHIER, isActive: true },
    });
    const area = await prisma.area.findFirstOrThrow({
      where: { organizationId: demoOrgId, isActive: true },
    });
    const pkg = await prisma.package.findFirstOrThrow({
      where: { organizationId: demoOrgId, isActive: true },
    });

    // Future date window so live browser payments cannot interfere with totals
    const reportDateStr = "2099-10-15";
    const reportPaidAt = new Date("2099-10-15T12:00:00");
    const reportMonth = "2099-10";

    const subA = await prisma.subscriber.create({
      data: {
        organizationId: demoOrgId,
        fullName: 'Phase9 Sub "Alpha", LLC',
        phone: "03007770001",
        areaId: area.id,
        packageId: pkg.id,
        status: SubscriberStatus.ACTIVE,
      },
    });
    createdSubscriberIds.push(subA.id);

    const subB = await prisma.subscriber.create({
      data: {
        organizationId: demoOrgId,
        fullName: "=SUM(A1) Injection Sub",
        phone: "03007770002",
        areaId: area.id,
        packageId: pkg.id,
        status: SubscriberStatus.ACTIVE,
      },
    });
    createdSubscriberIds.push(subB.id);

    // Bill A: 4000, paid 2500 (1500 pending)
    const billA = await prisma.bill.create({
      data: {
        organizationId: demoOrgId,
        billNumber: "INV-209910-0001",
        subscriberId: subA.id,
        billType: BillType.MONTHLY,
        billingMonth: reportMonth,
        description: "Oct 2099",
        baseAmount: new Prisma.Decimal("4000.00"),
        totalAmount: new Prisma.Decimal("4000.00"),
        paidAmount: new Prisma.Decimal("2500.00"),
        status: BillStatus.PARTIAL,
        dueDate: reportPaidAt,
        createdById: admin.id,
      },
    });
    createdBillIds.push(billA.id);

    // Bill B: 1000, unpaid (1000 pending)
    const billB = await prisma.bill.create({
      data: {
        organizationId: demoOrgId,
        billNumber: "INV-209910-0002",
        subscriberId: subB.id,
        billType: BillType.MONTHLY,
        billingMonth: reportMonth,
        description: "Oct 2099",
        baseAmount: new Prisma.Decimal("1000.00"),
        totalAmount: new Prisma.Decimal("1000.00"),
        paidAmount: new Prisma.Decimal("0.00"),
        status: BillStatus.UNPAID,
        dueDate: reportPaidAt,
        createdById: admin.id,
      },
    });
    createdBillIds.push(billB.id);

    // Voided Bill C: 9000 — must be excluded from Monthly Summary & Defaulters
    const billVoid = await prisma.bill.create({
      data: {
        organizationId: demoOrgId,
        billNumber: "INV-209910-0003",
        subscriberId: subB.id,
        billType: BillType.AD_HOC,
        billingMonth: reportMonth,
        description: "Voided Oct Bill",
        baseAmount: new Prisma.Decimal("9000.00"),
        totalAmount: new Prisma.Decimal("9000.00"),
        paidAmount: new Prisma.Decimal("0.00"),
        status: BillStatus.VOID,
        voidReason: "Phase 9 test exclusion",
        voidedById: admin.id,
        voidedAt: reportPaidAt,
        dueDate: reportPaidAt,
        createdById: admin.id,
      },
    });
    createdBillIds.push(billVoid.id);

    // Active CASH payment by Cashier: 1500
    const pay1 = await prisma.payment.create({
      data: {
        organizationId: demoOrgId,
        receiptNumber: "RCP-209910-0001",
        billId: billA.id,
        subscriberId: subA.id,
        amount: new Prisma.Decimal("1500.00"),
        paymentMethod: PaymentMethod.CASH,
        collectedById: cashier.id,
        paidAt: reportPaidAt,
      },
    });
    createdPaymentIds.push(pay1.id);

    // Active BANK_TRANSFER payment by Admin: 1000
    const pay2 = await prisma.payment.create({
      data: {
        organizationId: demoOrgId,
        receiptNumber: "RCP-209910-0002",
        billId: billA.id,
        subscriberId: subA.id,
        amount: new Prisma.Decimal("1000.00"),
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        referenceNumber: "BNK-99",
        collectedById: admin.id,
        paidAt: reportPaidAt,
      },
    });
    createdPaymentIds.push(pay2.id);

    // Voided payment: 5000 — must be excluded from Collection Report
    const payVoid = await prisma.payment.create({
      data: {
        organizationId: demoOrgId,
        receiptNumber: "RCP-209910-0003",
        billId: billA.id,
        subscriberId: subA.id,
        amount: new Prisma.Decimal("5000.00"),
        paymentMethod: PaymentMethod.CASH,
        collectedById: cashier.id,
        isVoided: true,
        voidReason: "Voided test payment",
        voidedById: admin.id,
        voidedAt: reportPaidAt,
        paidAt: reportPaidAt,
      },
    });
    createdPaymentIds.push(payVoid.id);

    // 1. Collection Report
    const collections = await getCollectionReport(demoOrgId, {
      startDate: reportDateStr,
      endDate: reportDateStr,
    });
    expect(collections.totalCollected).toBe(2500);
    expect(collections.paymentCount).toBe(2);
    expect(collections.methodBreakdown).toHaveLength(2);
    expect(collections.collectorBreakdown).toHaveLength(2);

    const cashierCollections = await getCollectionReport(demoOrgId, {
      startDate: reportDateStr,
      endDate: reportDateStr,
      collectedById: cashier.id,
    });
    expect(cashierCollections.totalCollected).toBe(1500);
    expect(cashierCollections.paymentCount).toBe(1);

    // 2. Defaulters Report (filter minBalance >= 1200 matches only subA with 1500 pending)
    const defaultersFiltered = await getDefaultersReport(demoOrgId, {
      areaId: area.id,
      minBalance: 1200,
    });
    const foundSubA = defaultersFiltered.items.find(
      (i) => i.subscriberId === subA.id
    );
    const foundSubB = defaultersFiltered.items.find(
      (i) => i.subscriberId === subB.id
    );
    expect(foundSubA?.totalPending).toBe(1500);
    expect(foundSubB).toBeUndefined();

    // Unfiltered minBalance includes subB with 1000 pending (voided 9000 excluded)
    const defaultersAllArea = await getDefaultersReport(demoOrgId, {
      areaId: area.id,
    });
    const foundSubBAll = defaultersAllArea.items.find(
      (i) => i.subscriberId === subB.id
    );
    expect(foundSubBAll?.totalPending).toBe(1000);
    expect(foundSubBAll?.unpaidBillsCount).toBe(1);

    // 3. Monthly Summary Report
    const monthly = await getMonthlyBillingSummary(demoOrgId, {
      billingMonth: reportMonth,
    });
    expect(monthly.billsCount).toBe(2);
    expect(monthly.totalBilled).toBe(5000);
    expect(monthly.totalCollected).toBe(2500);
    expect(monthly.totalPending).toBe(2500);
    expect(monthly.collectionRatePercent).toBe(50);
    expect(monthly.areaBreakdown).toHaveLength(1);
    expect(monthly.areaBreakdown[0].areaId).toBe(area.id);
  });

  it("escapes CSV cells safely (quotes, commas, formula injection) and enforces auth on export route", async () => {
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
    expect(escapeCsvCell("=cmd|'/C calc'!A0")).toBe("'=cmd|'/C calc'!A0");
    expect(escapeCsvCell("+1234")).toBe("'+1234");
    expect(escapeCsvCell("-500")).toBe("'-500");
    expect(escapeCsvCell("@SUM(1+1)")).toBe("'@SUM(1+1)");

    const csvSample = buildCsvString(
      ["Name", "Formula"],
      [['Sub, "One"', "=1+1"]]
    );
    expect(csvSample).toBe('Name,Formula\n"Sub, ""One""",\'=1+1');

    // Unauthenticated export returns 401
    setSessionUser(null);
    const unauthRes = await exportReportsGet(
      new NextRequest(
        "http://localhost/api/reports/export?type=collections&startDate=2099-10-15&endDate=2099-10-15"
      )
    );
    expect(unauthRes.status).toBe(401);

    // Cashier export for collections automatically scopes to cashier's own collections
    const cashier = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.CASHIER, isActive: true },
    });
    setSessionUser(cashier);
    const cashierRes = await exportReportsGet(
      new NextRequest(
        "http://localhost/api/reports/export?type=collections&startDate=2099-10-15&endDate=2099-10-15"
      )
    );
    expect(cashierRes.status).toBe(200);
    expect(cashierRes.headers.get("content-type")).toContain("text/csv");
    expect(cashierRes.headers.get("content-disposition")).toContain(
      'attachment; filename="collections-2099-10-15-to-2099-10-15.csv"'
    );
    const cashierCsv = await cashierRes.text();
    expect(cashierCsv).toContain("RCP-209910-0001");
    expect(cashierCsv).not.toContain("RCP-209910-0002");

    // Admin export for monthly summary returns CSV with escaped subscriber/area data
    const admin = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.ADMIN, isActive: true },
    });
    setSessionUser(admin);
    const monthlyRes = await exportReportsGet(
      new NextRequest(
        "http://localhost/api/reports/export?type=monthly&billingMonth=2099-10"
      )
    );
    expect(monthlyRes.status).toBe(200);
    const monthlyCsv = await monthlyRes.text();
    expect(monthlyCsv).toContain("5000.00");
    expect(monthlyCsv).toContain("2500.00");
  });

  it("enforces ADMIN-only access on getAuditLogs and supports filtering", async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.ADMIN, isActive: true },
    });
    const cashier = await prisma.user.findFirstOrThrow({
      where: { organizationId: demoOrgId, role: Role.CASHIER, isActive: true },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: demoOrgId,
        actorId: admin.id,
        action: "PHASE9_TEST_ACTION",
        entityType: "Phase9Entity",
        entityId: "entity-999",
        metadata: { sampleKey: "sampleValue" },
      },
    });

    // Unauthenticated rejected
    setSessionUser(null);
    await expect(getAuditLogs()).rejects.toThrow(/unauthorized/i);

    // CASHIER rejected
    setSessionUser(cashier);
    await expect(getAuditLogs()).rejects.toThrow(/forbidden/i);

    // ADMIN succeeds and filters accurately
    setSessionUser(admin);
    const result = await getAuditLogs({
      actorId: admin.id,
      action: "PHASE9_TEST_ACTION",
      entityType: "Phase9Entity",
    });

    expect(result.totalCount).toBe(1);
    expect(result.items[0].entityId).toBe("entity-999");
    expect(result.items[0].metadata).toEqual({ sampleKey: "sampleValue" });
  });
});
