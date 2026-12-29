import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const mockAuth = vi.fn();

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import { createArea, deleteArea, updateArea } from "@/actions/areas";
import {
  createPackage,
  deletePackage,
  togglePackageStatus,
  updatePackage,
} from "@/actions/packages";
import { updateCompanySettings } from "@/actions/settings";
import { createStaff, toggleStaffActive, updateStaff } from "@/actions/staff";
import { verifyCredentials } from "@/lib/auth-helpers";

const createdAreaIds: string[] = [];
const createdPackageIds: string[] = [];
const createdUserIds: string[] = [];
let testStartTime: Date;
let demoOrgId: string;
let demoOrgName: string;
let originalSettings: {
  ispName: string;
  phone: string | null;
  address: string | null;
  currencySymbol: string;
  receiptFooter: string | null;
} | null = null;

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

  originalSettings = await prisma.companySetting.findUnique({
    where: { organizationId: demoOrgId },
    select: {
      ispName: true,
      phone: true,
      address: true,
      currencySymbol: true,
      receiptFooter: true,
    },
  });
});

afterAll(async () => {
  // Restore original CompanySetting
  if (originalSettings && demoOrgId) {
    await prisma.companySetting.upsert({
      where: { organizationId: demoOrgId },
      update: originalSettings,
      create: { organizationId: demoOrgId, ...originalSettings },
    });
  }

  // Delete audit logs generated during this test run before deleting temp users
  await prisma.auditLog.deleteMany({
    where: { createdAt: { gte: testStartTime } },
  });

  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  }
  if (createdPackageIds.length > 0) {
    await prisma.package.deleteMany({
      where: { id: { in: createdPackageIds } },
    });
  }
  if (createdAreaIds.length > 0) {
    await prisma.area.deleteMany({
      where: { id: { in: createdAreaIds } },
    });
  }

  await prisma.$disconnect();
});

describe("Phase 5 Master Data CRUD & RBAC", () => {
  it("blocks CASHIER from all Admin-only master data actions", async () => {
    const cashier = await prisma.user.findUniqueOrThrow({
      where: { email: "ejaz@isp.local" },
    });
    setSessionUser(cashier);

    const areaRes = await createArea({ name: "Unauthorized Area" });
    expect(areaRes.success).toBe(false);

    const pkgRes = await createPackage({
      name: "Unauthorized Pkg",
      speedLabel: "10 Mbps",
      monthlyPrice: 1500,
    });
    expect(pkgRes.success).toBe(false);

    const staffRes = await createStaff({
      fullName: "Unauthorized Staff",
      email: "unauth@isp.local",
      phone: "03005551234",
      password: "Password@123",
      role: "CASHIER",
      isActive: true,
    });
    expect(staffRes.success).toBe(false);

    const settingsRes = await updateCompanySettings({
      ispName: "Hacked ISP",
      currencySymbol: "USD",
    });
    expect(settingsRes.success).toBe(false);
  });

  it("supports Area CRUD and blocks deletion when subscribers are linked", async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });
    setSessionUser(admin);

    const uniqueName = `Test Area ${Date.now()}`;
    const created = await createArea({
      name: uniqueName,
      description: "Temporary test zone",
      isActive: true,
    });
    expect(created.success).toBe(true);
    if (!created.success) return;
    createdAreaIds.push(created.data.id);

    const updated = await updateArea(created.data.id, {
      name: `${uniqueName} Updated`,
      description: "Updated test description",
      isActive: false,
    });
    expect(updated.success).toBe(true);
    if (updated.success) {
      expect(updated.data.isActive).toBe(false);
    }

    // Attempt to delete a seeded area that has linked subscribers
    const linkedArea = await prisma.area.findFirstOrThrow({
      where: { organizationId: demoOrgId, subscribers: { some: {} } },
    });
    const blockedDelete = await deleteArea(linkedArea.id);
    expect(blockedDelete.success).toBe(false);
    if (!blockedDelete.success) {
      expect(blockedDelete.error).toContain("Cannot delete area");
    }

    // Deleting unused area succeeds
    const deleted = await deleteArea(created.data.id);
    expect(deleted.success).toBe(true);
    const idx = createdAreaIds.indexOf(created.data.id);
    if (idx !== -1) createdAreaIds.splice(idx, 1);
  });

  it("supports Package CRUD, status toggle, and price validation", async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });
    setSessionUser(admin);

    const invalidPrice = await createPackage({
      name: "Invalid Price Plan",
      speedLabel: "5 Mbps",
      monthlyPrice: 0,
    });
    expect(invalidPrice.success).toBe(false);

    const uniquePkgName = `Test 100M ${Date.now()}`;
    const created = await createPackage({
      name: uniquePkgName,
      speedLabel: "100 Mbps",
      monthlyPrice: 7500,
      isActive: true,
    });
    expect(created.success).toBe(true);
    if (!created.success) return;
    createdPackageIds.push(created.data.id);
    expect(created.data.monthlyPrice).toBe(7500);

    const updated = await updatePackage(created.data.id, {
      name: `${uniquePkgName} Plus`,
      speedLabel: "100 Mbps Symmetrical",
      monthlyPrice: 8200,
    });
    expect(updated.success).toBe(true);
    if (updated.success) {
      expect(updated.data.monthlyPrice).toBe(8200);
    }

    const toggled = await togglePackageStatus(created.data.id);
    expect(toggled.success).toBe(true);
    if (toggled.success) {
      expect(toggled.data.isActive).toBe(false);
    }

    const deleted = await deletePackage(created.data.id);
    expect(deleted.success).toBe(true);
    const idx = createdPackageIds.indexOf(created.data.id);
    if (idx !== -1) createdPackageIds.splice(idx, 1);
  });

  it("supports Staff creation with hashed password, login via email/phone, unique checks, and self-deactivation guard", async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });
    setSessionUser(admin);

    // Self-deactivation guard
    const selfToggle = await toggleStaffActive(admin.id);
    expect(selfToggle.success).toBe(false);
    if (!selfToggle.success) {
      expect(selfToggle.error).toContain("cannot deactivate your own");
    }

    // Strictly single-ADMIN rule: reject creating a second ADMIN
    const secondAdminAttempt = await createStaff({
      fullName: "Second Admin Attempt",
      email: `second-admin-${Date.now()}@isp.local`,
      phone: "03006667779",
      password: "Password@123",
      role: "ADMIN",
      isActive: true,
    });
    expect(secondAdminAttempt.success).toBe(false);
    if (!secondAdminAttempt.success) {
      expect(secondAdminAttempt.error).toContain("Strictly one ADMIN");
    }

    // Strictly single-ADMIN rule: reject demoting ADMIN to CASHIER
    const demoteAdminAttempt = await updateStaff({
      id: admin.id,
      fullName: admin.fullName,
      email: admin.email ?? "",
      phone: admin.phone ?? "",
      role: "CASHIER",
      isActive: true,
    });
    expect(demoteAdminAttempt.success).toBe(false);
    if (!demoteAdminAttempt.success) {
      expect(demoteAdminAttempt.error).toContain("demote");
    }

    // Strictly single-ADMIN rule: reject promoting CASHIER to ADMIN
    const cashier = await prisma.user.findUniqueOrThrow({
      where: { email: "ejaz@isp.local" },
    });
    const promoteCashierAttempt = await updateStaff({
      id: cashier.id,
      fullName: cashier.fullName,
      email: cashier.email ?? "",
      phone: cashier.phone ?? "",
      role: "ADMIN",
      isActive: true,
    });
    expect(promoteCashierAttempt.success).toBe(false);
    if (!promoteCashierAttempt.success) {
      expect(promoteCashierAttempt.error).toContain("promote");
    }

    // Duplicate email rejection
    const dupEmail = await createStaff({
      fullName: "Dup Email Staff",
      email: "admin@isp.local",
      phone: "03006667771",
      password: "Password@123",
      role: "CASHIER",
      isActive: true,
    });
    expect(dupEmail.success).toBe(false);

    // Duplicate phone rejection
    const dupPhone = await createStaff({
      fullName: "Dup Phone Staff",
      email: "unique-staff-test@isp.local",
      phone: "03002222222",
      password: "Password@123",
      role: "CASHIER",
      isActive: true,
    });
    expect(dupPhone.success).toBe(false);

    // Create new staff member
    const testEmail = `collector-${Date.now()}@isp.local`;
    const testPhone = `0399${String(Date.now()).slice(-7)}`;
    const created = await createStaff({
      fullName: "Test Collector",
      email: testEmail,
      phone: testPhone,
      password: "Collector@123",
      role: "CASHIER",
      isActive: true,
    });
    expect(created.success).toBe(true);
    if (!created.success) return;
    createdUserIds.push(created.data.id);

    const dbUser = await prisma.user.findUniqueOrThrow({
      where: { id: created.data.id },
    });
    expect(dbUser.passwordHash).not.toBe("Collector@123");
    expect(await bcrypt.compare("Collector@123", dbUser.passwordHash)).toBe(
      true
    );

    // Login works with both email and phone
    const loginByEmail = await verifyCredentials(testEmail, "Collector@123");
    expect(loginByEmail?.id).toBe(created.data.id);
    const loginByPhone = await verifyCredentials(testPhone, "Collector@123");
    expect(loginByPhone?.id).toBe(created.data.id);

    // Update & reset password
    const updated = await updateStaff({
      id: created.data.id,
      fullName: "Test Collector Updated",
      email: testEmail,
      phone: testPhone,
      password: "NewPassword@456",
      role: "CASHIER",
      isActive: true,
    });
    expect(updated.success).toBe(true);

    const loginNewPass = await verifyCredentials(
      testPhone,
      "NewPassword@456"
    );
    expect(loginNewPass?.id).toBe(created.data.id);

    // Deactivate & verify login blocked
    const deactivated = await toggleStaffActive(created.data.id);
    expect(deactivated.success).toBe(true);
    if (deactivated.success) {
      expect(deactivated.data.isActive).toBe(false);
    }

    const blockedLogin = await verifyCredentials(
      testEmail,
      "NewPassword@456"
    );
    expect(blockedLogin).toBeNull();
  });

  it("updates CompanySetting and restores original values cleanly", async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });
    setSessionUser(admin);

    const updated = await updateCompanySettings({
      ispName: "Updated Test ISP",
      phone: "051-999-888-777",
      address: "Test Plaza, Islamabad",
      currencySymbol: "Rs.",
      receiptFooter: "Temporary test footer",
    });

    expect(updated.success).toBe(true);
    if (updated.success) {
      expect(updated.data.ispName).toBe("Updated Test ISP");
      expect(updated.data.currencySymbol).toBe("Rs.");
    }

    const fetched = await prisma.companySetting.findUniqueOrThrow({
      where: { organizationId: demoOrgId },
    });
    expect(fetched.ispName).toBe("Updated Test ISP");
    expect(fetched.currencySymbol).toBe("Rs.");
  });
});
