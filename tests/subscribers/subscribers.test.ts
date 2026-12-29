import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Role, SubscriberStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const mockAuth = vi.fn();

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import {
  createSubscriber,
  updateSubscriber,
  updateSubscriberStatus,
} from "@/actions/subscribers";
import { getSubscriberProfile, getSubscribers } from "@/lib/subscribers";

const createdSubscriberIds: string[] = [];
let testStartTime: Date;
let demoOrgId: string;
let demoOrgName: string;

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

describe("Phase 6 Subscribers Directory & Profile", () => {
  it("allows both ADMIN and CASHIER to create, update, and transition status of subscribers", async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@isp.local" },
    });
    const cashier = await prisma.user.findUniqueOrThrow({
      where: { email: "ejaz@isp.local" },
    });
    const areas = await prisma.area.findMany({
      where: { organizationId: demoOrgId, isActive: true },
      orderBy: { name: "asc" },
      take: 2,
    });
    const packages = await prisma.package.findMany({
      where: { organizationId: demoOrgId, isActive: true },
      orderBy: { monthlyPrice: "asc" },
      take: 2,
    });
    expect(areas.length).toBeGreaterThanOrEqual(2);
    expect(packages.length).toBeGreaterThanOrEqual(2);

    // 1. CASHIER creates a subscriber
    setSessionUser(cashier);
    const uniqueSuffix = String(Date.now()).slice(-6);
    const createdByCashier = await createSubscriber({
      fullName: `Cashier Test Sub ${uniqueSuffix}`,
      phone: `0312${uniqueSuffix}1`,
      address: "Street 10, Test Block",
      areaId: areas[0].id,
      packageId: packages[0].id,
      pppoeUsername: `cashier.sub.${uniqueSuffix}`,
      status: "ACTIVE",
      notes: "Created by cashier",
    });
    expect(createdByCashier.success).toBe(true);
    if (!createdByCashier.success) return;
    createdSubscriberIds.push(createdByCashier.data.id);
    expect(createdByCashier.data.areaName).toBe(areas[0].name);
    expect(createdByCashier.data.status).toBe(SubscriberStatus.ACTIVE);

    // 2. ADMIN updates the subscriber
    setSessionUser(admin);
    const updatedByAdmin = await updateSubscriber(createdByCashier.data.id, {
      fullName: `Admin Updated Sub ${uniqueSuffix}`,
      phone: `0313${uniqueSuffix}2`,
      address: "Street 20, Updated Block",
      areaId: areas[1].id,
      packageId: packages[1].id,
      customPrice: 4200,
      pppoeUsername: `cashier.sub.${uniqueSuffix}`,
      status: "ACTIVE",
    });
    expect(updatedByAdmin.success).toBe(true);
    if (updatedByAdmin.success) {
      expect(updatedByAdmin.data.areaName).toBe(areas[1].name);
      expect(updatedByAdmin.data.effectiveMonthlyPrice).toBe(4200);
    }

    // 3. CASHIER changes status (ACTIVE -> SUSPENDED -> DISCONNECTED)
    setSessionUser(cashier);
    const suspended = await updateSubscriberStatus(
      createdByCashier.data.id,
      SubscriberStatus.SUSPENDED
    );
    expect(suspended.success).toBe(true);
    if (suspended.success) {
      expect(suspended.data.status).toBe(SubscriberStatus.SUSPENDED);
    }

    const disconnected = await updateSubscriberStatus(
      createdByCashier.data.id,
      SubscriberStatus.DISCONNECTED
    );
    expect(disconnected.success).toBe(true);
    if (disconnected.success) {
      expect(disconnected.data.status).toBe(SubscriberStatus.DISCONNECTED);
    }
  });

  it("rejects missing required fields, invalid area/package IDs, and duplicate pppoeUsername", async () => {
    const cashier = await prisma.user.findUniqueOrThrow({
      where: { email: "ejaz@isp.local" },
    });
    setSessionUser(cashier);

    const area = await prisma.area.findFirstOrThrow({
      where: { organizationId: demoOrgId, isActive: true },
    });
    const pkg = await prisma.package.findFirstOrThrow({
      where: { organizationId: demoOrgId, isActive: true },
    });

    const missingName = await createSubscriber({
      fullName: "",
      phone: "03001112233",
      areaId: area.id,
      packageId: pkg.id,
      status: "ACTIVE",
    });
    expect(missingName.success).toBe(false);

    const invalidArea = await createSubscriber({
      fullName: "Invalid Area Sub",
      phone: "03001112233",
      areaId: "nonexistent-area-id",
      packageId: pkg.id,
      status: "ACTIVE",
    });
    expect(invalidArea.success).toBe(false);

    const invalidPkg = await createSubscriber({
      fullName: "Invalid Package Sub",
      phone: "03001112233",
      areaId: area.id,
      packageId: "nonexistent-package-id",
      status: "ACTIVE",
    });
    expect(invalidPkg.success).toBe(false);

    // Duplicate pppoeUsername against seeded subscriber "tariq.g11"
    const dupPppoe = await createSubscriber({
      fullName: "Duplicate PPPoE Sub",
      phone: "03001112244",
      areaId: area.id,
      packageId: pkg.id,
      pppoeUsername: "tariq.g11",
      status: "ACTIVE",
    });
    expect(dupPppoe.success).toBe(false);
    if (!dupPppoe.success) {
      expect(dupPppoe.error).toContain("PPPoE username");
    }
  });

  it("filters subscribers via getSubscribers by search (name, phone, pppoe), area, and status", async () => {
    const byName = await getSubscribers(demoOrgId, { search: "Tariq" });
    expect(byName.items.some((s) => s.pppoeUsername === "tariq.g11")).toBe(
      true
    );

    const byPhone = await getSubscribers(demoOrgId, { search: "03111001002" });
    expect(byPhone.items.length).toBe(1);
    expect(byPhone.items[0].fullName).toBe("Ayesha Khan");

    const byPppoe = await getSubscribers(demoOrgId, { search: "bilal.mkt" });
    expect(byPppoe.items.length).toBe(1);
    expect(byPppoe.items[0].effectiveMonthlyPrice).toBe(4500);

    const suspendedSubscribers = await prisma.subscriber.findMany({
      where: {
        organizationId: demoOrgId,
        isDeleted: false,
        status: SubscriberStatus.SUSPENDED,
      },
      select: { id: true },
    });
    const suspendedOnly = await getSubscribers(demoOrgId, {
      status: SubscriberStatus.SUSPENDED,
    });
    expect(
      suspendedOnly.items.every(
        (s) => s.status === SubscriberStatus.SUSPENDED
      )
    ).toBe(true);
    expect(suspendedOnly.totalCount).toBe(suspendedSubscribers.length);

    const sectorG11 = await prisma.area.findUniqueOrThrow({
      where: {
        organizationId_name: {
          organizationId: demoOrgId,
          name: "Sector G-11",
        },
      },
    });
    const byArea = await getSubscribers(demoOrgId, { areaId: sectorG11.id });
    expect(byArea.items.every((s) => s.areaId === sectorG11.id)).toBe(true);
    expect(byArea.items.length).toBeGreaterThanOrEqual(2);
  });

  it("returns full subscriber profile with zero balances when no bills exist", async () => {
    const area = await prisma.area.findFirstOrThrow({
      where: { organizationId: demoOrgId, isActive: true },
    });
    const pkg = await prisma.package.findFirstOrThrow({
      where: { organizationId: demoOrgId, isActive: true },
    });

    const cleanSub = await prisma.subscriber.create({
      data: {
        organizationId: demoOrgId,
        fullName: "Zero Balance Profile Test",
        phone: `0377000${Date.now().toString().slice(-4)}`,
        areaId: area.id,
        packageId: pkg.id,
        status: SubscriberStatus.ACTIVE,
      },
    });
    createdSubscriberIds.push(cleanSub.id);

    const profile = await getSubscriberProfile(demoOrgId, cleanSub.id);
    expect(profile).not.toBeNull();
    if (!profile) return;

    expect(profile.subscriber.fullName).toBe("Zero Balance Profile Test");
    expect(profile.currencySymbol).toBe("PKR");
    expect(profile.financialSummary.totalBilled).toBe(0);
    expect(profile.financialSummary.totalPaid).toBe(0);
    expect(profile.financialSummary.outstandingBalance).toBe(0);
    expect(profile.bills).toEqual([]);
    expect(profile.payments).toEqual([]);

    const missingProfile = await getSubscriberProfile(
      demoOrgId,
      "nonexistent-sub-id"
    );
    expect(missingProfile).toBeNull();
  });
});
