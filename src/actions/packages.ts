"use server";

import { Prisma } from "@prisma/client";
import { handleActionError, validationErrorResult } from "@/lib/action-utils";
import { createAuditLog } from "@/lib/audit";
import { requireTenantAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { safeRevalidatePaths } from "@/lib/revalidate";
import {
  packageSchema,
  type PackageInput,
} from "@/lib/validators/master-data";
import type { ActionResult, PackageItem } from "@/types";

function serializePackage(pkg: {
  id: string;
  name: string;
  speedLabel: string;
  monthlyPrice: Prisma.Decimal;
  isActive: boolean;
  createdAt: Date;
  _count?: { subscribers: number };
}): PackageItem {
  return {
    id: pkg.id,
    name: pkg.name,
    speedLabel: pkg.speedLabel,
    monthlyPrice: Number(pkg.monthlyPrice.toFixed(2)),
    isActive: pkg.isActive,
    subscribersCount: pkg._count?.subscribers ?? 0,
    createdAt: pkg.createdAt.toISOString(),
  };
}

export async function createPackage(
  input: PackageInput
): Promise<ActionResult<PackageItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    const parsed = packageSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const monthlyPrice = new Prisma.Decimal(parsed.data.monthlyPrice.toFixed(2));
    const isActive = parsed.data.isActive ?? true;

    const pkg = await prisma.$transaction(async (tx) => {
      const created = await tx.package.create({
        data: {
          organizationId,
          name: parsed.data.name,
          speedLabel: parsed.data.speedLabel,
          monthlyPrice,
          isActive,
        },
        include: { _count: { select: { subscribers: true } } },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "PACKAGE_CREATED",
          entityType: "Package",
          entityId: created.id,
          metadata: {
            name: created.name,
            speedLabel: created.speedLabel,
            monthlyPrice: Number(created.monthlyPrice.toFixed(2)),
            isActive: created.isActive,
          },
        },
        tx
      );

      return created;
    });

    safeRevalidatePaths([{ path: "/packages" }, { path: "/subscribers" }]);
    return { success: true, data: serializePackage(pkg) };
  } catch (error) {
    return handleActionError(error, "Failed to create internet package.");
  }
}

export async function updatePackage(
  id: string,
  input: PackageInput
): Promise<ActionResult<PackageItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    if (!id) {
      return { success: false, error: "Package ID is required." };
    }

    const parsed = packageSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const existing = await prisma.package.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!existing) {
      return { success: false, error: "Internet package not found." };
    }

    const monthlyPrice = new Prisma.Decimal(parsed.data.monthlyPrice.toFixed(2));

    const pkg = await prisma.$transaction(async (tx) => {
      const updated = await tx.package.update({
        where: { id },
        data: {
          name: parsed.data.name,
          speedLabel: parsed.data.speedLabel,
          monthlyPrice,
          ...(parsed.data.isActive !== undefined
            ? { isActive: parsed.data.isActive }
            : {}),
        },
        include: { _count: { select: { subscribers: true } } },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "PACKAGE_UPDATED",
          entityType: "Package",
          entityId: updated.id,
          metadata: {
            name: updated.name,
            speedLabel: updated.speedLabel,
            monthlyPrice: Number(updated.monthlyPrice.toFixed(2)),
            isActive: updated.isActive,
          },
        },
        tx
      );

      return updated;
    });

    safeRevalidatePaths([{ path: "/packages" }, { path: "/subscribers" }]);
    return { success: true, data: serializePackage(pkg) };
  } catch (error) {
    return handleActionError(error, "Failed to update internet package.");
  }
}

export async function togglePackageStatus(
  id: string
): Promise<ActionResult<PackageItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    if (!id) {
      return { success: false, error: "Package ID is required." };
    }

    const existing = await prisma.package.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      return { success: false, error: "Internet package not found." };
    }

    const pkg = await prisma.$transaction(async (tx) => {
      const updated = await tx.package.update({
        where: { id },
        data: { isActive: !existing.isActive },
        include: { _count: { select: { subscribers: true } } },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: updated.isActive
            ? "PACKAGE_ACTIVATED"
            : "PACKAGE_DEACTIVATED",
          entityType: "Package",
          entityId: updated.id,
          metadata: { name: updated.name, isActive: updated.isActive },
        },
        tx
      );

      return updated;
    });

    safeRevalidatePaths([{ path: "/packages" }, { path: "/subscribers" }]);
    return { success: true, data: serializePackage(pkg) };
  } catch (error) {
    return handleActionError(error, "Failed to update package status.");
  }
}

export async function deletePackage(
  id: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    if (!id) {
      return { success: false, error: "Package ID is required." };
    }

    const existing = await prisma.package.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!existing) {
      return { success: false, error: "Internet package not found." };
    }

    const linkedSubscribers = await prisma.subscriber.count({
      where: { packageId: id, organizationId },
    });

    if (linkedSubscribers > 0) {
      return {
        success: false,
        error: `Cannot delete package because ${linkedSubscribers} subscriber${linkedSubscribers === 1 ? " is" : "s are"} assigned to it. Deactivate it instead.`,
      };
    }

    await prisma.$transaction(async (tx) => {
      const deleted = await tx.package.delete({
        where: { id },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "PACKAGE_DELETED",
          entityType: "Package",
          entityId: deleted.id,
          metadata: { name: deleted.name },
        },
        tx
      );
    });

    safeRevalidatePaths([{ path: "/packages" }, { path: "/subscribers" }]);
    return { success: true, data: { id } };
  } catch (error) {
    return handleActionError(error, "Failed to delete internet package.");
  }
}
