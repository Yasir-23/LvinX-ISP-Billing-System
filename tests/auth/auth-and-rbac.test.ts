import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const mockAuth = vi.fn();

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import {
  ForbiddenError,
  UnauthorizedError,
  isAdminOnlyRoute,
  requireAuth,
  requireRole,
  requireSuperAdmin,
  requireTenantAdmin,
  requireTenantAuth,
  verifyCredentials,
} from "@/lib/auth-helpers";

const createdUserIds: string[] = [];

beforeEach(() => {
  mockAuth.mockReset();
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  }
  await prisma.$disconnect();
});

describe("verifyCredentials (Email & Phone login)", () => {
  it("authenticates SUPER_ADMIN with null organizationId", async () => {
    const superAdmin = await verifyCredentials(
      "superadmin@lvinx.local",
      "SuperAdmin@123"
    );
    expect(superAdmin).not.toBeNull();
    expect(superAdmin?.role).toBe(Role.SUPER_ADMIN);
    expect(superAdmin?.organizationId).toBeNull();
    expect(superAdmin?.organizationName).toBeNull();
  });

  it("authenticates Admin with normalized email and with phone", async () => {
    const demoOrg = await prisma.organization.findUniqueOrThrow({
      where: { slug: "demo-isp" },
    });

    const byEmail = await verifyCredentials("  Admin@ISP.Local ", "Admin@123");
    expect(byEmail).not.toBeNull();
    expect(byEmail?.role).toBe(Role.ADMIN);
    expect(byEmail?.email).toBe("admin@isp.local");
    expect(byEmail?.phone).toBe("03001111111");
    expect(byEmail?.organizationId).toBe(demoOrg.id);
    expect(byEmail?.organizationName).toBe(demoOrg.name);

    const byPhone = await verifyCredentials(" 03001111111 ", "Admin@123");
    expect(byPhone).not.toBeNull();
    expect(byPhone?.id).toBe(byEmail?.id);
    expect(byPhone?.role).toBe(Role.ADMIN);
    expect(byPhone?.organizationId).toBe(demoOrg.id);
  });

  it("authenticates Cashier (Ejaz) with email and with phone", async () => {
    const byEmail = await verifyCredentials("ejaz@isp.local", "Staff@123");
    expect(byEmail).not.toBeNull();
    expect(byEmail?.name).toBe("Ejaz");
    expect(byEmail?.role).toBe(Role.CASHIER);

    const byPhone = await verifyCredentials("03002222222", "Staff@123");
    expect(byPhone).not.toBeNull();
    expect(byPhone?.id).toBe(byEmail?.id);
    expect(byPhone?.role).toBe(Role.CASHIER);
  });

  it("rejects wrong password and non-existent identifiers", async () => {
    const wrongPass = await verifyCredentials("admin@isp.local", "WrongPass!");
    expect(wrongPass).toBeNull();

    const unknownEmail = await verifyCredentials(
      "nobody@isp.local",
      "Admin@123"
    );
    expect(unknownEmail).toBeNull();

    const unknownPhone = await verifyCredentials("03999999999", "Staff@123");
    expect(unknownPhone).toBeNull();

    const emptyCreds = await verifyCredentials("", "");
    expect(emptyCreds).toBeNull();
  });

  it("rejects inactive user even when password is correct", async () => {
    const demoOrg = await prisma.organization.findUniqueOrThrow({
      where: { slug: "demo-isp" },
    });
    const passwordHash = await bcrypt.hash("Inactive@123", 10);
    const inactiveUser = await prisma.user.create({
      data: {
        organizationId: demoOrg.id,
        fullName: "Inactive Test Staff",
        email: "inactive-test@isp.local",
        phone: "03008888888",
        passwordHash,
        role: Role.CASHIER,
        isActive: false,
      },
    });
    createdUserIds.push(inactiveUser.id);

    const byEmail = await verifyCredentials(
      "inactive-test@isp.local",
      "Inactive@123"
    );
    expect(byEmail).toBeNull();

    const byPhone = await verifyCredentials("03008888888", "Inactive@123");
    expect(byPhone).toBeNull();
  });
});

describe("RBAC helpers and Admin-only route checks", () => {
  it("identifies Admin-only routes vs shared staff routes", () => {
    expect(isAdminOnlyRoute("/staff")).toBe(true);
    expect(isAdminOnlyRoute("/staff/new")).toBe(true);
    expect(isAdminOnlyRoute("/settings")).toBe(true);
    expect(isAdminOnlyRoute("/audit-logs")).toBe(true);
    expect(isAdminOnlyRoute("/areas")).toBe(true);
    expect(isAdminOnlyRoute("/packages")).toBe(true);

    expect(isAdminOnlyRoute("/")).toBe(false);
    expect(isAdminOnlyRoute("/subscribers")).toBe(false);
    expect(isAdminOnlyRoute("/bills")).toBe(false);
    expect(isAdminOnlyRoute("/payments")).toBe(false);
    expect(isAdminOnlyRoute("/reports")).toBe(false);
  });

  it("throws UnauthorizedError when unauthenticated or inactive in requireAuth", async () => {
    const demoOrg = await prisma.organization.findUniqueOrThrow({
      where: { slug: "demo-isp" },
    });
    mockAuth.mockResolvedValueOnce(null);
    await expect(requireAuth()).rejects.toBeInstanceOf(UnauthorizedError);

    const passwordHash = await bcrypt.hash("InactiveSession@123", 10);
    const inactiveUser = await prisma.user.create({
      data: {
        organizationId: demoOrg.id,
        fullName: "Deactivated Session Staff",
        email: "deactivated-session@isp.local",
        phone: "03007777777",
        passwordHash,
        role: Role.CASHIER,
        isActive: false,
      },
    });
    createdUserIds.push(inactiveUser.id);

    mockAuth.mockResolvedValueOnce({
      user: {
        id: inactiveUser.id,
        name: inactiveUser.fullName,
        email: inactiveUser.email,
        phone: inactiveUser.phone,
        role: inactiveUser.role,
        organizationId: inactiveUser.organizationId,
        organizationName: demoOrg.name,
      },
    });

    await expect(requireAuth()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("allows ADMIN on ADMIN-only actions and blocks CASHIER with ForbiddenError", async () => {
    const demoOrg = await prisma.organization.findUniqueOrThrow({
      where: { slug: "demo-isp" },
    });
    const superAdmin = await prisma.user.findUniqueOrThrow({
      where: { email: "superadmin@lvinx.local" },
    });
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });
    const cashier = await prisma.user.findUniqueOrThrow({
      where: { email: "ejaz@isp.local" },
    });

    // ADMIN allowed on ADMIN-only action
    mockAuth.mockResolvedValueOnce({
      user: {
        id: admin.id,
        name: admin.fullName,
        email: admin.email,
        phone: admin.phone,
        role: admin.role,
        organizationId: admin.organizationId,
        organizationName: demoOrg.name,
      },
    });
    const adminResult = await requireRole([Role.ADMIN]);
    expect(adminResult.id).toBe(admin.id);
    expect(adminResult.role).toBe(Role.ADMIN);

    // CASHIER blocked on ADMIN-only action
    mockAuth.mockResolvedValueOnce({
      user: {
        id: cashier.id,
        name: cashier.fullName,
        email: cashier.email,
        phone: cashier.phone,
        role: cashier.role,
        organizationId: cashier.organizationId,
        organizationName: demoOrg.name,
      },
    });
    await expect(requireRole([Role.ADMIN])).rejects.toBeInstanceOf(
      ForbiddenError
    );

    // CASHIER allowed on shared ADMIN/CASHIER action
    mockAuth.mockResolvedValueOnce({
      user: {
        id: cashier.id,
        name: cashier.fullName,
        email: cashier.email,
        phone: cashier.phone,
        role: cashier.role,
        organizationId: cashier.organizationId,
        organizationName: demoOrg.name,
      },
    });
    const cashierResult = await requireRole([Role.ADMIN, Role.CASHIER]);
    expect(cashierResult.id).toBe(cashier.id);
    expect(cashierResult.role).toBe(Role.CASHIER);

    // Multi-tenant helpers: requireSuperAdmin, requireTenantAuth, requireTenantAdmin
    mockAuth.mockResolvedValue({
      user: {
        id: superAdmin.id,
        name: superAdmin.fullName,
        email: superAdmin.email,
        phone: superAdmin.phone,
        role: superAdmin.role,
        organizationId: null,
        organizationName: null,
      },
    });
    const superAdminRes = await requireSuperAdmin();
    expect(superAdminRes.role).toBe(Role.SUPER_ADMIN);
    await expect(requireTenantAuth()).rejects.toBeInstanceOf(ForbiddenError);

    mockAuth.mockResolvedValue({
      user: {
        id: admin.id,
        name: admin.fullName,
        email: admin.email,
        phone: admin.phone,
        role: admin.role,
        organizationId: admin.organizationId,
        organizationName: demoOrg.name,
      },
    });
    await expect(requireSuperAdmin()).rejects.toBeInstanceOf(ForbiddenError);
    const tenantAdminCtx = await requireTenantAdmin();
    expect(tenantAdminCtx.organizationId).toBe(demoOrg.id);

    mockAuth.mockResolvedValue({
      user: {
        id: cashier.id,
        name: cashier.fullName,
        email: cashier.email,
        phone: cashier.phone,
        role: cashier.role,
        organizationId: cashier.organizationId,
        organizationName: demoOrg.name,
      },
    });
    const tenantCashierCtx = await requireTenantAuth();
    expect(tenantCashierCtx.organizationId).toBe(demoOrg.id);
    await expect(requireTenantAdmin()).rejects.toBeInstanceOf(ForbiddenError);
  });
});
