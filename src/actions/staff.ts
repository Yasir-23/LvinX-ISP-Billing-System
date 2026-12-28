"use server";

import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { handleActionError, validationErrorResult } from "@/lib/action-utils";
import { createAuditLog } from "@/lib/audit";
import { requireTenantAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { safeRevalidatePaths } from "@/lib/revalidate";
import {
  createStaffSchema,
  updateStaffSchema,
  type CreateStaffInput,
  type UpdateStaffInput,
} from "@/lib/validators/master-data";
import type { ActionResult, StaffItem } from "@/types";

function serializeStaff(user: {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: Role;
  isActive: boolean;
  createdAt: Date;
}): StaffItem {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function createStaff(
  input: CreateStaffInput
): Promise<ActionResult<StaffItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    const parsed = createStaffSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    if (parsed.data.role && parsed.data.role !== Role.CASHIER) {
      return {
        success: false,
        error:
          "Strictly one ADMIN account is allowed. New staff members can only be created as CASHIER.",
      };
    }

    const email = parsed.data.email?.trim()
      ? parsed.data.email.trim().toLowerCase()
      : null;
    const phone = parsed.data.phone?.trim() ? parsed.data.phone.trim() : null;
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);

    const createdUser = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          organizationId,
          fullName: parsed.data.fullName,
          email,
          phone,
          passwordHash,
          role: Role.CASHIER,
          isActive: parsed.data.isActive,
        },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "STAFF_CREATED",
          entityType: "User",
          entityId: created.id,
          metadata: {
            fullName: created.fullName,
            email: created.email,
            phone: created.phone,
            role: created.role,
            isActive: created.isActive,
          },
        },
        tx
      );

      return created;
    });

    safeRevalidatePaths([{ path: "/staff" }]);
    return { success: true, data: serializeStaff(createdUser) };
  } catch (error) {
    return handleActionError(error, "Failed to create staff account.");
  }
}

export async function updateStaff(
  input: UpdateStaffInput
): Promise<ActionResult<StaffItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    const parsed = updateStaffSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    if (parsed.data.id === actor.id && parsed.data.isActive === false) {
      return {
        success: false,
        error: "You cannot deactivate your own currently logged-in account.",
      };
    }

    const existing = await prisma.user.findFirst({
      where: {
        id: parsed.data.id,
        organizationId,
        role: { in: [Role.ADMIN, Role.CASHIER] },
      },
      select: { id: true, role: true },
    });
    if (!existing) {
      return { success: false, error: "Staff member not found." };
    }

    if (
      existing.role === Role.ADMIN &&
      parsed.data.role &&
      parsed.data.role !== Role.ADMIN
    ) {
      return {
        success: false,
        error: "Cannot demote the ADMIN account to CASHIER.",
      };
    }

    if (
      existing.role === Role.CASHIER &&
      parsed.data.role &&
      parsed.data.role !== Role.CASHIER
    ) {
      return {
        success: false,
        error:
          "Cannot promote a CASHIER account to ADMIN. Strictly one ADMIN account is permitted.",
      };
    }

    const email = parsed.data.email?.trim()
      ? parsed.data.email.trim().toLowerCase()
      : null;
    const phone = parsed.data.phone?.trim() ? parsed.data.phone.trim() : null;
    const hasNewPassword = Boolean(
      parsed.data.password && parsed.data.password.length > 0
    );
    const passwordHash = hasNewPassword
      ? await bcrypt.hash(parsed.data.password!, 10)
      : undefined;

    const updatedUser = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: parsed.data.id },
        data: {
          fullName: parsed.data.fullName,
          email,
          phone,
          role: existing.role,
          isActive: parsed.data.isActive,
          ...(passwordHash ? { passwordHash } : {}),
        },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "STAFF_UPDATED",
          entityType: "User",
          entityId: updated.id,
          metadata: {
            fullName: updated.fullName,
            email: updated.email,
            phone: updated.phone,
            role: updated.role,
            isActive: updated.isActive,
            passwordReset: hasNewPassword,
          },
        },
        tx
      );

      return updated;
    });

    safeRevalidatePaths([{ path: "/staff" }]);
    return { success: true, data: serializeStaff(updatedUser) };
  } catch (error) {
    return handleActionError(error, "Failed to update staff account.");
  }
}

export async function toggleStaffActive(
  id: string
): Promise<ActionResult<StaffItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    if (!id) {
      return { success: false, error: "Staff ID is required." };
    }

    if (id === actor.id) {
      return {
        success: false,
        error: "You cannot deactivate your own currently logged-in account.",
      };
    }

    const existing = await prisma.user.findFirst({
      where: {
        id,
        organizationId,
        role: { in: [Role.ADMIN, Role.CASHIER] },
      },
    });
    if (!existing) {
      return { success: false, error: "Staff member not found." };
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { isActive: !existing.isActive },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: updated.isActive ? "STAFF_ACTIVATED" : "STAFF_DEACTIVATED",
          entityType: "User",
          entityId: updated.id,
          metadata: {
            fullName: updated.fullName,
            isActive: updated.isActive,
          },
        },
        tx
      );

      return updated;
    });

    safeRevalidatePaths([{ path: "/staff" }]);
    return { success: true, data: serializeStaff(updatedUser) };
  } catch (error) {
    return handleActionError(error, "Failed to toggle staff status.");
  }
}
