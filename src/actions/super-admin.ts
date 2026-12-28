"use server";

import { OrganizationStatus, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { handleActionError, validationErrorResult } from "@/lib/action-utils";
import { createAuditLog } from "@/lib/audit";
import { requireSuperAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { safeRevalidatePaths } from "@/lib/revalidate";
import {
  createOrganizationAdminSchema,
  createOrganizationSchema,
  resetOrganizationUserPasswordSchema,
  type CreateOrganizationAdminInput,
  type CreateOrganizationInput,
} from "@/lib/validators/super-admin";
import type { ActionResult, OrganizationUserItem } from "@/types";

export async function createOrganization(
  input: CreateOrganizationInput
): Promise<ActionResult<{ id: string; name: string; slug: string }>> {
  try {
    const actor = await requireSuperAdmin();
    const parsed = createOrganizationSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const data = parsed.data;
    const adminPhone = data.adminPhone?.trim() ? data.adminPhone.trim() : null;
    const passwordHash = await bcrypt.hash(data.adminPassword, 10);

    const createdOrg = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: data.ispName,
          slug: data.slug,
          status: OrganizationStatus.ACTIVE,
        },
      });

      await tx.companySetting.create({
        data: {
          organizationId: org.id,
          ispName: data.ispName,
          currencySymbol: data.currencySymbol,
        },
      });

      const adminUser = await tx.user.create({
        data: {
          organizationId: org.id,
          fullName: data.adminName,
          email: data.adminEmail,
          phone: adminPhone,
          passwordHash,
          role: Role.ADMIN,
          isActive: true,
        },
      });

      await createAuditLog(
        {
          organizationId: org.id,
          actorId: actor.id,
          action: "ORGANIZATION_CREATED",
          entityType: "Organization",
          entityId: org.id,
          metadata: {
            ispName: org.name,
            slug: org.slug,
            currencySymbol: data.currencySymbol,
            initialAdminId: adminUser.id,
            initialAdminEmail: adminUser.email,
          },
        },
        tx
      );

      return org;
    });

    safeRevalidatePaths([{ path: "/super-admin" }]);
    return {
      success: true,
      data: {
        id: createdOrg.id,
        name: createdOrg.name,
        slug: createdOrg.slug,
      },
    };
  } catch (error) {
    return handleActionError(error, "Failed to create ISP organization.");
  }
}

export async function toggleOrganizationStatus(
  organizationId: string
): Promise<ActionResult<{ id: string; name: string; status: OrganizationStatus }>> {
  try {
    const actor = await requireSuperAdmin();

    const existing = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, status: true },
    });

    if (!existing) {
      return { success: false, error: "Organization not found." };
    }

    const nextStatus =
      existing.status === OrganizationStatus.ACTIVE
        ? OrganizationStatus.SUSPENDED
        : OrganizationStatus.ACTIVE;

    const updated = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.update({
        where: { id: organizationId },
        data: { status: nextStatus },
        select: { id: true, name: true, status: true },
      });

      await createAuditLog(
        {
          organizationId: org.id,
          actorId: actor.id,
          action: "ORGANIZATION_STATUS_CHANGED",
          entityType: "Organization",
          entityId: org.id,
          metadata: {
            previousStatus: existing.status,
            newStatus: org.status,
          },
        },
        tx
      );

      return org;
    });

    safeRevalidatePaths([
      { path: "/super-admin" },
      { path: `/super-admin/organizations/${organizationId}` },
    ]);

    return { success: true, data: updated };
  } catch (error) {
    return handleActionError(error, "Failed to update organization status.");
  }
}

export async function createOrganizationAdmin(
  organizationId: string,
  input: CreateOrganizationAdminInput
): Promise<ActionResult<OrganizationUserItem>> {
  try {
    const actor = await requireSuperAdmin();
    const parsed = createOrganizationAdminSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true },
    });

    if (!org) {
      return { success: false, error: "Organization not found." };
    }

    const data = parsed.data;
    const phone = data.phone?.trim() ? data.phone.trim() : null;
    const passwordHash = await bcrypt.hash(data.password, 10);

    const createdUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          organizationId,
          fullName: data.fullName,
          email: data.email,
          phone,
          passwordHash,
          role: Role.ADMIN,
          isActive: data.isActive ?? true,
        },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "ORGANIZATION_ADMIN_CREATED",
          entityType: "User",
          entityId: user.id,
          metadata: {
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            role: user.role,
            isActive: user.isActive,
          },
        },
        tx
      );

      return user;
    });

    safeRevalidatePaths([
      { path: "/super-admin" },
      { path: `/super-admin/organizations/${organizationId}` },
    ]);

    return {
      success: true,
      data: {
        id: createdUser.id,
        fullName: createdUser.fullName,
        email: createdUser.email,
        phone: createdUser.phone,
        role: createdUser.role,
        isActive: createdUser.isActive,
        createdAt: createdUser.createdAt.toISOString(),
      },
    };
  } catch (error) {
    return handleActionError(error, "Failed to create ISP admin user.");
  }
}

export async function toggleOrganizationUserStatus(
  organizationId: string,
  userId: string
): Promise<ActionResult<{ id: string; fullName: string; isActive: boolean }>> {
  try {
    const actor = await requireSuperAdmin();

    const target = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId,
        role: { in: [Role.ADMIN, Role.CASHIER] },
      },
      select: { id: true, fullName: true, isActive: true, role: true },
    });

    if (!target) {
      return {
        success: false,
        error: "User account not found in this organization.",
      };
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: target.id },
        data: { isActive: !target.isActive },
        select: { id: true, fullName: true, isActive: true },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "ORGANIZATION_USER_STATUS_CHANGED",
          entityType: "User",
          entityId: user.id,
          metadata: {
            fullName: user.fullName,
            role: target.role,
            previousActive: target.isActive,
            newActive: user.isActive,
          },
        },
        tx
      );

      return user;
    });

    safeRevalidatePaths([
      { path: "/super-admin" },
      { path: `/super-admin/organizations/${organizationId}` },
    ]);

    return { success: true, data: updated };
  } catch (error) {
    return handleActionError(error, "Failed to update user status.");
  }
}

export async function resetOrganizationUserPassword(
  organizationId: string,
  userId: string,
  newPassword: string
): Promise<ActionResult<{ id: string; fullName: string }>> {
  try {
    const actor = await requireSuperAdmin();
    const parsed = resetOrganizationUserPasswordSchema.safeParse({ newPassword });
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const target = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId,
        role: { in: [Role.ADMIN, Role.CASHIER] },
      },
      select: { id: true, fullName: true, role: true },
    });

    if (!target) {
      return {
        success: false,
        error: "User account not found in this organization.",
      };
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: { passwordHash },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "ORGANIZATION_USER_PASSWORD_RESET",
          entityType: "User",
          entityId: target.id,
          metadata: {
            fullName: target.fullName,
            role: target.role,
          },
        },
        tx
      );
    });

    safeRevalidatePaths([
      { path: `/super-admin/organizations/${organizationId}` },
    ]);

    return {
      success: true,
      data: { id: target.id, fullName: target.fullName },
    };
  } catch (error) {
    return handleActionError(error, "Failed to reset user password.");
  }
}
