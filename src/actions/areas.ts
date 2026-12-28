"use server";

import { handleActionError, validationErrorResult } from "@/lib/action-utils";
import { createAuditLog } from "@/lib/audit";
import { requireTenantAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { safeRevalidatePaths } from "@/lib/revalidate";
import { areaSchema, type AreaInput } from "@/lib/validators/master-data";
import type { ActionResult, AreaItem } from "@/types";

function serializeArea(area: {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  _count?: { subscribers: number };
}): AreaItem {
  return {
    id: area.id,
    name: area.name,
    description: area.description,
    isActive: area.isActive,
    subscribersCount: area._count?.subscribers ?? 0,
    createdAt: area.createdAt.toISOString(),
  };
}

export async function createArea(
  input: AreaInput
): Promise<ActionResult<AreaItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    const parsed = areaSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const description = parsed.data.description?.trim() || null;
    const isActive = parsed.data.isActive ?? true;

    const area = await prisma.$transaction(async (tx) => {
      const created = await tx.area.create({
        data: {
          organizationId,
          name: parsed.data.name,
          description,
          isActive,
        },
        include: { _count: { select: { subscribers: true } } },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "AREA_CREATED",
          entityType: "Area",
          entityId: created.id,
          metadata: { name: created.name, isActive: created.isActive },
        },
        tx
      );

      return created;
    });

    safeRevalidatePaths([{ path: "/areas" }, { path: "/subscribers" }]);
    return { success: true, data: serializeArea(area) };
  } catch (error) {
    return handleActionError(error, "Failed to create area.");
  }
}

export async function updateArea(
  id: string,
  input: AreaInput
): Promise<ActionResult<AreaItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    if (!id) {
      return { success: false, error: "Area ID is required." };
    }

    const parsed = areaSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const existing = await prisma.area.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!existing) {
      return { success: false, error: "Area not found." };
    }

    const description = parsed.data.description?.trim() || null;

    const area = await prisma.$transaction(async (tx) => {
      const updated = await tx.area.update({
        where: { id },
        data: {
          name: parsed.data.name,
          description,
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
          action: "AREA_UPDATED",
          entityType: "Area",
          entityId: updated.id,
          metadata: { name: updated.name, isActive: updated.isActive },
        },
        tx
      );

      return updated;
    });

    safeRevalidatePaths([{ path: "/areas" }, { path: "/subscribers" }]);
    return { success: true, data: serializeArea(area) };
  } catch (error) {
    return handleActionError(error, "Failed to update area.");
  }
}

export async function deleteArea(
  id: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    if (!id) {
      return { success: false, error: "Area ID is required." };
    }

    const existing = await prisma.area.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!existing) {
      return { success: false, error: "Area not found." };
    }

    const linkedSubscribers = await prisma.subscriber.count({
      where: { areaId: id, organizationId },
    });

    if (linkedSubscribers > 0) {
      return {
        success: false,
        error: `Cannot delete area because ${linkedSubscribers} subscriber${linkedSubscribers === 1 ? " is" : "s are"} assigned to it. Deactivate it instead.`,
      };
    }

    await prisma.$transaction(async (tx) => {
      const deleted = await tx.area.delete({
        where: { id },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "AREA_DELETED",
          entityType: "Area",
          entityId: deleted.id,
          metadata: { name: deleted.name },
        },
        tx
      );
    });

    safeRevalidatePaths([{ path: "/areas" }, { path: "/subscribers" }]);
    return { success: true, data: { id } };
  } catch (error) {
    return handleActionError(error, "Failed to delete area.");
  }
}
