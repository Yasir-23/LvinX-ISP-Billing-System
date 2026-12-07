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
  it("authenticates Admin with normalized email and with phone", async () => {
    const byEmail = await verifyCredentials("  Admin@ISP.Local ", "Admin@123");
    expect(byEmail).not.toBeNull();
    expect(byEmail?.role).toBe(Role.ADMIN);
    expect(byEmail?.email).toBe("admin@isp.local");
    expect(byEmail?.phone).toBe("03001111111");

    const byPhone = await verifyCredentials(" 03001111111 ", "Admin@123");
    expect(byPhone).not.toBeNull();
    expect(byPhone?.id).toBe(byEmail?.id);
    expect(byPhone?.role).toBe(Role.ADMIN);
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
    const passwordHash = await bcrypt.hash("Inactive@123", 10);
    const inactiveUser = await prisma.user.create({
      data: {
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
    mockAuth.mockResolvedValueOnce(null);
    await expect(requireAuth()).rejects.toBeInstanceOf(UnauthorizedError);

    const passwordHash = await bcrypt.hash("InactiveSession@123", 10);
    const inactiveUser = await prisma.user.create({
      data: {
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
      },
    });

    await expect(requireAuth()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("allows ADMIN on ADMIN-only actions and blocks CASHIER with ForbiddenError", async () => {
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
      },
    });
    const cashierResult = await requireRole([Role.ADMIN, Role.CASHIER]);
    expect(cashierResult.id).toBe(cashier.id);
    expect(cashierResult.role).toBe(Role.CASHIER);
  });
});
