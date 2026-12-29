import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BillStatus,
  OrganizationStatus,
  PaymentMethod,
  Role,
  SubscriberStatus,
} from "@prisma/client";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";

const mockAuth = vi.fn();

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import { createArea, deleteArea, updateArea } from "@/actions/areas";
import { createAdHocBill, generateBulkMonthlyBills, voidBill } from "@/actions/bills";
import { createPackage, togglePackageStatus } from "@/actions/packages";
import { recordPayment, voidPayment } from "@/actions/payments";
import { toggleStaffActive } from "@/actions/staff";
import {
  createSubscriber,
  updateSubscriber,
  updateSubscriberStatus,
} from "@/actions/subscribers";
import {
  createOrganization,
  createOrganizationAdmin,
  resetOrganizationUserPassword,
  toggleOrganizationStatus,
} from "@/actions/super-admin";
import { getAuditLogs } from "@/lib/audit-logs";
import {
  UnauthorizedError,
  requireAuth,
  requireTenantAuth,
  verifyCredentials,
} from "@/lib/auth-helpers";
import { getBills } from "@/lib/bills";
import { getDashboardKpis } from "@/lib/dashboard";
import { getPaymentReceipt, getPayments } from "@/lib/payments";
import {
  getCollectionReport,
  getDefaultersReport,
  getMonthlyBillingSummary,
} from "@/lib/reports";
import { getSubscriberProfile, getSubscribers } from "@/lib/subscribers";
import { getOrganizationDetail, getPlatformOverview } from "@/lib/super-admin";

const createdOrgIds: string[] = [];
let superAdminUser: {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
};

function setSession(user: {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  organizationId: string | null;
  organizationName: string | null;
}) {
  mockAuth.mockResolvedValue({
    user: {
      id: user.id,
      name: user.name,
      email: user.email ?? "",
      phone: user.phone,
      role: user.role,
      organizationId: user.organizationId,
      organizationName: user.organizationName,
    },
  });
}

beforeAll(async () => {
  superAdminUser = await prisma.user.findFirstOrThrow({
    where: { role: Role.SUPER_ADMIN, isActive: true },
    select: { id: true, fullName: true, email: true, phone: true },
  });
});

afterAll(async () => {
  if (createdOrgIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.payment.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.bill.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.subscriber.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.package.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.area.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.user.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.companySetting.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.organization.deleteMany({
      where: { id: { in: createdOrgIds } },
    });
  }

  await prisma.$disconnect();
});

describe("Multi-Tenant Isolation & Super Admin Portal", () => {
  it("isolates tenant data, allows identical slugs/names/pppoe across orgs, blocks cross-tenant mutations, and enforces org suspension", async () => {
    const suffix = String(Date.now()).slice(-6);

    // 1. SUPER_ADMIN creates Org A and Org B
    setSession({
      id: superAdminUser.id,
      name: superAdminUser.fullName,
      email: superAdminUser.email,
      phone: superAdminUser.phone,
      role: Role.SUPER_ADMIN,
      organizationId: null,
      organizationName: null,
    });

    const orgARes = await createOrganization({
      ispName: `Tenant Alpha ${suffix}`,
      slug: `tenant-alpha-${suffix}`,
      currencySymbol: "PKR",
      adminName: "Alpha Admin",
      adminEmail: `alpha-admin-${suffix}@test.local`,
      adminPhone: `03551${suffix}`,
      adminPassword: "Password@123",
    });
    expect(orgARes.success).toBe(true);
    if (!orgARes.success) return;
    createdOrgIds.push(orgARes.data.id);

    const orgBRes = await createOrganization({
      ispName: `Tenant Beta ${suffix}`,
      slug: `tenant-beta-${suffix}`,
      currencySymbol: "USD",
      adminName: "Beta Admin",
      adminEmail: `beta-admin-${suffix}@test.local`,
      adminPhone: `03552${suffix}`,
      adminPassword: "Password@123",
    });
    expect(orgBRes.success).toBe(true);
    if (!orgBRes.success) return;
    createdOrgIds.push(orgBRes.data.id);

    const orgAId = orgARes.data.id;
    const orgBId = orgBRes.data.id;

    const orgAAdmin = await prisma.user.findUniqueOrThrow({
      where: { email: `alpha-admin-${suffix}@test.local` },
    });
    const orgBAdmin = await prisma.user.findUniqueOrThrow({
      where: { email: `beta-admin-${suffix}@test.local` },
    });

    // 2. Both orgs create Area, Package, and Subscriber with identical names & PPPoE username
    setSession({
      id: orgAAdmin.id,
      name: orgAAdmin.fullName,
      email: orgAAdmin.email,
      phone: orgAAdmin.phone,
      role: Role.ADMIN,
      organizationId: orgAId,
      organizationName: orgARes.data.name,
    });

    const areaA = await createArea({ name: "Shared Zone", isActive: true });
    const pkgA = await createPackage({
      name: "Shared Fiber 20M",
      speedLabel: "20 Mbps",
      monthlyPrice: 2500,
      isActive: true,
    });
    expect(areaA.success).toBe(true);
    expect(pkgA.success).toBe(true);
    if (!areaA.success || !pkgA.success) return;

    const subA = await createSubscriber({
      fullName: "Alpha Customer",
      phone: `03661${suffix}`,
      areaId: areaA.data.id,
      packageId: pkgA.data.id,
      pppoeUsername: `shared.pppoe.${suffix}`,
      status: SubscriberStatus.ACTIVE,
    });
    expect(subA.success).toBe(true);
    if (!subA.success) return;

    setSession({
      id: orgBAdmin.id,
      name: orgBAdmin.fullName,
      email: orgBAdmin.email,
      phone: orgBAdmin.phone,
      role: Role.ADMIN,
      organizationId: orgBId,
      organizationName: orgBRes.data.name,
    });

    const areaB = await createArea({ name: "Shared Zone", isActive: true });
    const pkgB = await createPackage({
      name: "Shared Fiber 20M",
      speedLabel: "20 Mbps",
      monthlyPrice: 3500,
      isActive: true,
    });
    expect(areaB.success).toBe(true);
    expect(pkgB.success).toBe(true);
    if (!areaB.success || !pkgB.success) return;

    const subB = await createSubscriber({
      fullName: "Beta Customer",
      phone: `03662${suffix}`,
      areaId: areaB.data.id,
      packageId: pkgB.data.id,
      pppoeUsername: `shared.pppoe.${suffix}`,
      status: SubscriberStatus.ACTIVE,
    });
    expect(subB.success).toBe(true);
    if (!subB.success) return;

    // 3. Create bill and payment inside Org B
    const bulkB = await generateBulkMonthlyBills({
      billingMonth: "2099-11",
      dueDate: "2099-11-10",
    });
    expect(bulkB.success).toBe(true);
    if (!bulkB.success) return;
    expect(bulkB.data.createdCount).toBe(1);

    const adHocB = await createAdHocBill({
      subscriberId: subB.data.id,
      billingMonth: "2099-11",
      description: "Beta Router Fee",
      amount: 1200,
      discount: 0,
      dueDate: "2099-11-15",
    });
    expect(adHocB.success).toBe(true);
    if (!adHocB.success) return;

    const billB = await prisma.bill.findFirstOrThrow({
      where: {
        organizationId: orgBId,
        subscriberId: subB.data.id,
        billingMonth: "2099-11",
        status: BillStatus.UNPAID,
      },
      orderBy: { createdAt: "asc" },
    });

    const payB = await recordPayment({
      billId: billB.id,
      amount: 3500,
      method: PaymentMethod.CASH,
    });
    expect(payB.success).toBe(true);
    if (!payB.success) return;

    // 4. Verify Org A data loaders do NOT see any Org B data
    setSession({
      id: orgAAdmin.id,
      name: orgAAdmin.fullName,
      email: orgAAdmin.email,
      phone: orgAAdmin.phone,
      role: Role.ADMIN,
      organizationId: orgAId,
      organizationName: orgARes.data.name,
    });

    const todayStr = format(new Date(), "yyyy-MM-dd");
    const [
      kpisA,
      subsA,
      subBProfileFromA,
      billsA,
      paymentsA,
      receiptBFromA,
      collectionA,
      defaultersA,
      monthlyA,
      auditA,
    ] = await Promise.all([
      getDashboardKpis(orgAId, orgAAdmin.id),
      getSubscribers(orgAId, { search: "Beta Customer" }),
      getSubscriberProfile(orgAId, subB.data.id),
      getBills(orgAId, { billingMonth: "2099-11" }),
      getPayments(orgAId, {}),
      getPaymentReceipt(payB.data.id, { organizationId: orgAId }),
      getCollectionReport(orgAId, { startDate: todayStr, endDate: todayStr }),
      getDefaultersReport(orgAId, {}),
      getMonthlyBillingSummary(orgAId, { billingMonth: "2099-11" }),
      getAuditLogs({}),
    ]);

    expect(kpisA.activeSubscribers).toBe(1);
    expect(kpisA.todayCollected).toBe(0);
    expect(kpisA.totalPendingBalance).toBe(0);
    expect(subsA.items).toHaveLength(0);
    expect(subBProfileFromA).toBeNull();
    expect(billsA.items).toHaveLength(0);
    expect(paymentsA.items).toHaveLength(0);
    expect(receiptBFromA).toBeNull();
    expect(collectionA.totalCollected).toBe(0);
    expect(defaultersA.items).toHaveLength(0);
    expect(monthlyA.billsCount).toBe(0);
    expect(
      auditA.items.every(
        (log) =>
          !log.entityId ||
          (log.entityId !== orgBId &&
            log.entityId !== subB.data.id &&
            log.entityId !== billB.id)
      )
    ).toBe(true);

    // Super Admin can view Org B receipt explicitly
    const receiptForSuperAdmin = await getPaymentReceipt(payB.data.id, {
      isSuperAdmin: true,
    });
    expect(receiptForSuperAdmin).not.toBeNull();

    // 5. Cross-tenant mutations from Org A targeting Org B IDs must fail cleanly
    const crossSubCreate = await createSubscriber({
      fullName: "Cross Tenant Attack",
      phone: "03999111222",
      areaId: areaB.data.id,
      packageId: pkgB.data.id,
      status: SubscriberStatus.ACTIVE,
    });
    expect(crossSubCreate.success).toBe(false);

    const crossSubUpdate = await updateSubscriber(subB.data.id, {
      fullName: "Hijacked Name",
      phone: "03999111223",
      areaId: areaA.data.id,
      packageId: pkgA.data.id,
      status: SubscriberStatus.ACTIVE,
    });
    expect(crossSubUpdate.success).toBe(false);

    const crossSubStatus = await updateSubscriberStatus(
      subB.data.id,
      SubscriberStatus.DISCONNECTED
    );
    expect(crossSubStatus.success).toBe(false);

    const crossBillCreate = await createAdHocBill({
      subscriberId: subB.data.id,
      billingMonth: "2099-11",
      description: "Cross Tenant Bill",
      amount: 500,
      discount: 0,
      dueDate: "2099-11-20",
    });
    expect(crossBillCreate.success).toBe(false);

    const crossBillVoid = await voidBill({
      billId: adHocB.data.id,
      reason: "Cross tenant void attempt",
    });
    expect(crossBillVoid.success).toBe(false);

    const crossPayment = await recordPayment({
      billId: adHocB.data.id,
      amount: 500,
      method: PaymentMethod.CASH,
    });
    expect(crossPayment.success).toBe(false);

    const crossPaymentVoid = await voidPayment({
      paymentId: payB.data.id,
      reason: "Cross tenant void payment attempt",
    });
    expect(crossPaymentVoid.success).toBe(false);

    const crossAreaUpdate = await updateArea(areaB.data.id, {
      name: "Hijacked Zone",
    });
    expect(crossAreaUpdate.success).toBe(false);

    const crossAreaDelete = await deleteArea(areaB.data.id);
    expect(crossAreaDelete.success).toBe(false);

    const crossPkgToggle = await togglePackageStatus(pkgB.data.id);
    expect(crossPkgToggle.success).toBe(false);

    const crossStaffToggle = await toggleStaffActive(orgBAdmin.id);
    expect(crossStaffToggle.success).toBe(false);

    // 6. Super Admin platform overview, org detail, second admin, password reset & suspension
    setSession({
      id: superAdminUser.id,
      name: superAdminUser.fullName,
      email: superAdminUser.email,
      phone: superAdminUser.phone,
      role: Role.SUPER_ADMIN,
      organizationId: null,
      organizationName: null,
    });

    const overview = await getPlatformOverview();
    const overviewOrgB = overview.organizations.find((o) => o.id === orgBId);
    expect(overviewOrgB?.subscriberCount).toBe(1);
    expect(overviewOrgB?.totalCollected).toBe(3500);

    const detailB = await getOrganizationDetail(orgBId);
    expect(detailB?.summary.totalSubscribers).toBe(1);
    expect(detailB?.summary.unpaidBillsCount).toBe(1);
    expect(detailB?.summary.unpaidAmount).toBe(1200);
    expect(detailB?.summary.totalCollected).toBe(3500);

    const secondAdmin = await createOrganizationAdmin(orgBId, {
      fullName: "Beta Co-Admin",
      email: `beta-coadmin-${suffix}@test.local`,
      phone: `03553${suffix}`,
      password: "OldPassword@123",
    });
    expect(secondAdmin.success).toBe(true);
    if (!secondAdmin.success) return;

    const resetRes = await resetOrganizationUserPassword(
      orgBId,
      secondAdmin.data.id,
      "NewPassword@999"
    );
    expect(resetRes.success).toBe(true);

    const coAdminLogin = await verifyCredentials(
      `beta-coadmin-${suffix}@test.local`,
      "NewPassword@999"
    );
    expect(coAdminLogin?.organizationId).toBe(orgBId);

    // Suspend Org B -> blocks login & active session checks for Org B, keeps Org A active
    const suspendedRes = await toggleOrganizationStatus(orgBId);
    expect(suspendedRes.success).toBe(true);
    if (suspendedRes.success) {
      expect(suspendedRes.data.status).toBe(OrganizationStatus.SUSPENDED);
    }

    const blockedOrgBLogin = await verifyCredentials(
      `beta-admin-${suffix}@test.local`,
      "Password@123"
    );
    expect(blockedOrgBLogin).toBeNull();

    setSession({
      id: orgBAdmin.id,
      name: orgBAdmin.fullName,
      email: orgBAdmin.email,
      phone: orgBAdmin.phone,
      role: Role.ADMIN,
      organizationId: orgBId,
      organizationName: orgBRes.data.name,
    });
    await expect(requireAuth()).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(requireTenantAuth()).rejects.toBeInstanceOf(UnauthorizedError);

    // Org A continues working unaffected
    const orgALogin = await verifyCredentials(
      `alpha-admin-${suffix}@test.local`,
      "Password@123"
    );
    expect(orgALogin?.organizationId).toBe(orgAId);

    // Reactivate Org B -> login restored
    setSession({
      id: superAdminUser.id,
      name: superAdminUser.fullName,
      email: superAdminUser.email,
      phone: superAdminUser.phone,
      role: Role.SUPER_ADMIN,
      organizationId: null,
      organizationName: null,
    });
    const reactivatedRes = await toggleOrganizationStatus(orgBId);
    expect(reactivatedRes.success).toBe(true);
    if (reactivatedRes.success) {
      expect(reactivatedRes.data.status).toBe(OrganizationStatus.ACTIVE);
    }

    const restoredOrgBLogin = await verifyCredentials(
      `beta-admin-${suffix}@test.local`,
      "Password@123"
    );
    expect(restoredOrgBLogin?.organizationId).toBe(orgBId);
  });
});
