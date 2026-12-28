"use server";

import { BillStatus, Prisma, SubscriberStatus } from "@prisma/client";
import { handleActionError, validationErrorResult } from "@/lib/action-utils";
import { createAuditLog } from "@/lib/audit";
import { requireTenantAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { safeRevalidatePaths } from "@/lib/revalidate";
import { serializeSubscriberRow } from "@/lib/subscribers";
import {
  subscriberSchema,
  updateSubscriberStatusSchema,
  type SubscriberInput,
} from "@/lib/validators/subscriber";
import type { ActionResult, SubscriberListItem } from "@/types";

function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function createSubscriber(
  input: SubscriberInput
): Promise<ActionResult<SubscriberListItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAuth();
    const parsed = subscriberSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const [area, pkg] = await Promise.all([
      prisma.area.findFirst({
        where: { id: parsed.data.areaId, organizationId },
        select: { id: true, isActive: true },
      }),
      prisma.package.findFirst({
        where: { id: parsed.data.packageId, organizationId },
        select: { id: true, isActive: true },
      }),
    ]);

    if (!area || !area.isActive) {
      return {
        success: false,
        error: "Selected area does not exist or is inactive.",
        fieldErrors: { areaId: ["Please select an active area."] },
      };
    }

    if (!pkg || !pkg.isActive) {
      return {
        success: false,
        error: "Selected internet package does not exist or is inactive.",
        fieldErrors: { packageId: ["Please select an active package."] },
      };
    }

    const customPrice =
      parsed.data.customPrice !== undefined && parsed.data.customPrice !== null
        ? new Prisma.Decimal(parsed.data.customPrice.toFixed(2))
        : null;

    const createdSubscriber = await prisma.$transaction(async (tx) => {
      const created = await tx.subscriber.create({
        data: {
          organizationId,
          fullName: parsed.data.fullName,
          phone: parsed.data.phone,
          cnicOrNationalId: emptyToNull(parsed.data.cnicOrNationalId),
          address: emptyToNull(parsed.data.address),
          areaId: parsed.data.areaId,
          packageId: parsed.data.packageId,
          customPrice,
          pppoeUsername: emptyToNull(parsed.data.pppoeUsername),
          macAddress: emptyToNull(parsed.data.macAddress),
          onuSerial: emptyToNull(parsed.data.onuSerial),
          staticIp: emptyToNull(parsed.data.staticIp),
          status: parsed.data.status,
          notes: emptyToNull(parsed.data.notes),
        },
        include: {
          area: { select: { name: true } },
          package: { select: { name: true, speedLabel: true, monthlyPrice: true } },
        },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "SUBSCRIBER_CREATED",
          entityType: "Subscriber",
          entityId: created.id,
          metadata: {
            fullName: created.fullName,
            phone: created.phone,
            areaId: created.areaId,
            packageId: created.packageId,
            pppoeUsername: created.pppoeUsername,
            status: created.status,
          },
        },
        tx
      );

      return created;
    });

    safeRevalidatePaths([
      { path: "/subscribers" },
      { path: "/" },
      { path: "/areas" },
      { path: "/packages" },
    ]);

    return {
      success: true,
      data: serializeSubscriberRow(createdSubscriber, 0),
    };
  } catch (error) {
    return handleActionError(error, "Failed to create subscriber.");
  }
}

export async function updateSubscriber(
  id: string,
  input: SubscriberInput
): Promise<ActionResult<SubscriberListItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAuth();
    if (!id) {
      return { success: false, error: "Subscriber ID is required." };
    }

    const parsed = subscriberSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const existing = await prisma.subscriber.findFirst({
      where: { id, organizationId, isDeleted: false },
      select: { id: true, areaId: true, packageId: true },
    });

    if (!existing) {
      return { success: false, error: "Subscriber not found." };
    }

    const [area, pkg] = await Promise.all([
      prisma.area.findFirst({
        where: { id: parsed.data.areaId, organizationId },
        select: { id: true, isActive: true },
      }),
      prisma.package.findFirst({
        where: { id: parsed.data.packageId, organizationId },
        select: { id: true, isActive: true },
      }),
    ]);

    if (!area || (parsed.data.areaId !== existing.areaId && !area.isActive)) {
      return {
        success: false,
        error: "Selected area does not exist or is inactive.",
        fieldErrors: { areaId: ["Please select an active area."] },
      };
    }

    if (
      !pkg ||
      (parsed.data.packageId !== existing.packageId && !pkg.isActive)
    ) {
      return {
        success: false,
        error: "Selected internet package does not exist or is inactive.",
        fieldErrors: { packageId: ["Please select an active package."] },
      };
    }

    const customPrice =
      parsed.data.customPrice !== undefined && parsed.data.customPrice !== null
        ? new Prisma.Decimal(parsed.data.customPrice.toFixed(2))
        : null;

    const updatedSubscriber = await prisma.$transaction(async (tx) => {
      const updated = await tx.subscriber.update({
        where: { id },
        data: {
          fullName: parsed.data.fullName,
          phone: parsed.data.phone,
          cnicOrNationalId: emptyToNull(parsed.data.cnicOrNationalId),
          address: emptyToNull(parsed.data.address),
          areaId: parsed.data.areaId,
          packageId: parsed.data.packageId,
          customPrice,
          pppoeUsername: emptyToNull(parsed.data.pppoeUsername),
          macAddress: emptyToNull(parsed.data.macAddress),
          onuSerial: emptyToNull(parsed.data.onuSerial),
          staticIp: emptyToNull(parsed.data.staticIp),
          status: parsed.data.status,
          notes: emptyToNull(parsed.data.notes),
        },
        include: {
          area: { select: { name: true } },
          package: { select: { name: true, speedLabel: true, monthlyPrice: true } },
          bills: {
            where: {
              organizationId,
              status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] },
            },
            select: { totalAmount: true, paidAmount: true },
          },
        },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "SUBSCRIBER_UPDATED",
          entityType: "Subscriber",
          entityId: updated.id,
          metadata: {
            fullName: updated.fullName,
            phone: updated.phone,
            areaId: updated.areaId,
            packageId: updated.packageId,
            pppoeUsername: updated.pppoeUsername,
            status: updated.status,
          },
        },
        tx
      );

      return updated;
    });

    let outstanding = new Prisma.Decimal(0);
    for (const bill of updatedSubscriber.bills) {
      outstanding = outstanding.plus(bill.totalAmount.minus(bill.paidAmount));
    }

    safeRevalidatePaths([
      { path: "/subscribers" },
      { path: `/subscribers/${id}` },
      { path: "/" },
      { path: "/areas" },
      { path: "/packages" },
    ]);

    return {
      success: true,
      data: serializeSubscriberRow(
        updatedSubscriber,
        Number(outstanding.toFixed(2))
      ),
    };
  } catch (error) {
    return handleActionError(error, "Failed to update subscriber.");
  }
}

export async function updateSubscriberStatus(
  id: string,
  status: SubscriberStatus
): Promise<ActionResult<SubscriberListItem>> {
  try {
    const { user: actor, organizationId } = await requireTenantAuth();
    const parsed = updateSubscriberStatusSchema.safeParse({ id, status });
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const existing = await prisma.subscriber.findFirst({
      where: { id: parsed.data.id, organizationId, isDeleted: false },
      select: { id: true, status: true },
    });

    if (!existing) {
      return { success: false, error: "Subscriber not found." };
    }

    const updatedSubscriber = await prisma.$transaction(async (tx) => {
      const updated = await tx.subscriber.update({
        where: { id: parsed.data.id },
        data: { status: parsed.data.status },
        include: {
          area: { select: { name: true } },
          package: { select: { name: true, speedLabel: true, monthlyPrice: true } },
          bills: {
            where: {
              organizationId,
              status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] },
            },
            select: { totalAmount: true, paidAmount: true },
          },
        },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "SUBSCRIBER_STATUS_UPDATED",
          entityType: "Subscriber",
          entityId: updated.id,
          metadata: {
            previousStatus: existing.status,
            status: updated.status,
          },
        },
        tx
      );

      return updated;
    });

    let outstanding = new Prisma.Decimal(0);
    for (const bill of updatedSubscriber.bills) {
      outstanding = outstanding.plus(bill.totalAmount.minus(bill.paidAmount));
    }

    safeRevalidatePaths([
      { path: "/subscribers" },
      { path: `/subscribers/${id}` },
      { path: "/" },
    ]);

    return {
      success: true,
      data: serializeSubscriberRow(
        updatedSubscriber,
        Number(outstanding.toFixed(2))
      ),
    };
  } catch (error) {
    return handleActionError(error, "Failed to update subscriber status.");
  }
}
