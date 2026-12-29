import { afterAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { BillStatus, BillType, PaymentMethod, Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const createdPaymentIds: string[] = [];
const createdBillIds: string[] = [];
const createdUserIds: string[] = [];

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
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  }
  await prisma.$disconnect();
});

describe("Database schema & seed verification", () => {
  it("has seeded SUPER_ADMIN, demo-isp Organization, CompanySetting, staff Users with bcryptjs hashes, Areas, Packages, and Subscribers", async () => {
    const superAdmin = await prisma.user.findUnique({
      where: { email: "superadmin@lvinx.local" },
    });
    expect(superAdmin).not.toBeNull();
    expect(superAdmin?.role).toBe(Role.SUPER_ADMIN);
    expect(superAdmin?.organizationId).toBeNull();
    expect(await bcrypt.compare("SuperAdmin@123", superAdmin!.passwordHash)).toBe(
      true
    );

    const demoOrg = await prisma.organization.findUnique({
      where: { slug: "demo-isp" },
    });
    expect(demoOrg).not.toBeNull();

    const settings = await prisma.companySetting.findUnique({
      where: { organizationId: demoOrg!.id },
    });
    expect(settings).not.toBeNull();
    expect(settings?.currencySymbol).toBe("PKR");
    expect(settings?.receiptFooter).toBeTruthy();

    const admin = await prisma.user.findUnique({
      where: { email: "admin@isp.local" },
    });
    expect(admin).not.toBeNull();
    expect(admin?.organizationId).toBe(demoOrg!.id);
    expect(admin?.phone).toBe("03001111111");
    expect(admin?.role).toBe(Role.ADMIN);
    expect(admin?.passwordHash).not.toBe("Admin@123");
    expect(admin?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(await bcrypt.compare("Admin@123", admin!.passwordHash)).toBe(true);

    const cashier = await prisma.user.findUnique({
      where: { email: "ejaz@isp.local" },
    });
    expect(cashier).not.toBeNull();
    expect(cashier?.organizationId).toBe(demoOrg!.id);
    expect(cashier?.fullName).toBe("Ejaz");
    expect(cashier?.phone).toBe("03002222222");
    expect(cashier?.role).toBe(Role.CASHIER);
    expect(cashier?.passwordHash).not.toBe("Staff@123");
    expect(cashier?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(await bcrypt.compare("Staff@123", cashier!.passwordHash)).toBe(true);

    const [areasCount, packagesCount, subscribersCount] = await Promise.all([
      prisma.area.count({ where: { organizationId: demoOrg!.id } }),
      prisma.package.count({ where: { organizationId: demoOrg!.id } }),
      prisma.subscriber.count({ where: { organizationId: demoOrg!.id } }),
    ]);

    expect(areasCount).toBeGreaterThanOrEqual(3);
    expect(packagesCount).toBeGreaterThanOrEqual(3);
    expect(subscribersCount).toBeGreaterThanOrEqual(3);
  });

  it("enforces unique constraints on User email and phone", async () => {
    const demoOrg = await prisma.organization.findUniqueOrThrow({
      where: { slug: "demo-isp" },
    });
    const tempHash = await bcrypt.hash("Temp@1234", 10);

    await expect(
      prisma.user.create({
        data: {
          organizationId: demoOrg.id,
          fullName: "Duplicate Email User",
          email: "admin@isp.local",
          phone: "03009999901",
          passwordHash: tempHash,
          role: Role.CASHIER,
        },
      })
    ).rejects.toMatchObject({ code: "P2002" });

    await expect(
      prisma.user.create({
        data: {
          organizationId: demoOrg.id,
          fullName: "Duplicate Phone User",
          email: "unique-test@isp.local",
          phone: "03002222222",
          passwordHash: tempHash,
          role: Role.CASHIER,
        },
      })
    ).rejects.toMatchObject({ code: "P2002" });

    const validTempUser = await prisma.user.create({
      data: {
        organizationId: demoOrg.id,
        fullName: "Temp Valid User",
        email: "temp-valid-test@isp.local",
        phone: "03009999902",
        passwordHash: tempHash,
        role: Role.CASHIER,
      },
    });
    createdUserIds.push(validTempUser.id);
    expect(validTempUser.id).toBeTruthy();
  });

  it("enforces partial unique index on Bill (blocks duplicate non-voided monthly bills, allows re-billing after VOID)", async () => {
    const demoOrg = await prisma.organization.findUniqueOrThrow({
      where: { slug: "demo-isp" },
    });
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });
    const subscriber = await prisma.subscriber.findFirstOrThrow({
      where: { organizationId: demoOrg.id, isDeleted: false },
    });

    const testMonth = "2099-01";
    const dueDate = new Date("2099-01-10T00:00:00.000Z");

    const firstBill = await prisma.bill.create({
      data: {
        organizationId: demoOrg.id,
        billNumber: `INV-TEST-${Date.now()}-1`,
        subscriberId: subscriber.id,
        billType: BillType.MONTHLY,
        billingMonth: testMonth,
        description: "Test Monthly Bill 1",
        baseAmount: new Prisma.Decimal("1500.00"),
        totalAmount: new Prisma.Decimal("1500.00"),
        dueDate,
        createdById: admin.id,
      },
    });
    createdBillIds.push(firstBill.id);

    await expect(
      prisma.bill.create({
        data: {
          organizationId: demoOrg.id,
          billNumber: `INV-TEST-${Date.now()}-2`,
          subscriberId: subscriber.id,
          billType: BillType.MONTHLY,
          billingMonth: testMonth,
          description: "Test Duplicate Monthly Bill",
          baseAmount: new Prisma.Decimal("1500.00"),
          totalAmount: new Prisma.Decimal("1500.00"),
          dueDate,
          createdById: admin.id,
        },
      })
    ).rejects.toThrow();

    await prisma.bill.update({
      where: { id: firstBill.id },
      data: {
        status: BillStatus.VOID,
        voidReason: "Automated test void",
        voidedById: admin.id,
        voidedAt: new Date(),
      },
    });

    const replacementBill = await prisma.bill.create({
      data: {
        organizationId: demoOrg.id,
        billNumber: `INV-TEST-${Date.now()}-3`,
        subscriberId: subscriber.id,
        billType: BillType.MONTHLY,
        billingMonth: testMonth,
        description: "Test Replacement Monthly Bill After Void",
        baseAmount: new Prisma.Decimal("1500.00"),
        totalAmount: new Prisma.Decimal("1500.00"),
        dueDate,
        createdById: admin.id,
      },
    });
    createdBillIds.push(replacementBill.id);

    expect(replacementBill.status).toBe(BillStatus.UNPAID);
    expect(replacementBill.billingMonth).toBe(testMonth);
  });

  it("requires a valid collectedById foreign key on Payment", async () => {
    const demoOrg = await prisma.organization.findUniqueOrThrow({
      where: { slug: "demo-isp" },
    });
    const cashier = await prisma.user.findUniqueOrThrow({
      where: { email: "ejaz@isp.local" },
    });
    const subscriber = await prisma.subscriber.findFirstOrThrow({
      where: { organizationId: demoOrg.id, isDeleted: false },
    });

    const bill = await prisma.bill.create({
      data: {
        organizationId: demoOrg.id,
        billNumber: `INV-PAYTEST-${Date.now()}`,
        subscriberId: subscriber.id,
        billType: BillType.AD_HOC,
        description: "Test Ad-Hoc Bill for Payment FK",
        baseAmount: new Prisma.Decimal("1000.00"),
        totalAmount: new Prisma.Decimal("1000.00"),
        dueDate: new Date("2099-02-10T00:00:00.000Z"),
        createdById: cashier.id,
      },
    });
    createdBillIds.push(bill.id);

    await expect(
      prisma.payment.create({
        data: {
          organizationId: demoOrg.id,
          receiptNumber: `RCP-BAD-${Date.now()}`,
          billId: bill.id,
          subscriberId: subscriber.id,
          amount: new Prisma.Decimal("1000.00"),
          paymentMethod: PaymentMethod.CASH,
          collectedById: "nonexistent-collector-id",
        },
      })
    ).rejects.toMatchObject({ code: "P2003" });

    const validPayment = await prisma.payment.create({
      data: {
        organizationId: demoOrg.id,
        receiptNumber: `RCP-OK-${Date.now()}`,
        billId: bill.id,
        subscriberId: subscriber.id,
        amount: new Prisma.Decimal("1000.00"),
        paymentMethod: PaymentMethod.CASH,
        collectedById: cashier.id,
      },
    });
    createdPaymentIds.push(validPayment.id);

    expect(validPayment.collectedById).toBe(cashier.id);
  });
});
