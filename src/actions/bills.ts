"use server";

import {
  BillStatus,
  BillType,
  Prisma,
  SubscriberStatus,
} from "@prisma/client";
import { format, parse } from "date-fns";
import { handleActionError, validationErrorResult } from "@/lib/action-utils";
import { createAuditLog } from "@/lib/audit";
import { requireTenantAdmin, requireTenantAuth } from "@/lib/auth-helpers";
import { formatBillNumber, getNextBillSequence } from "@/lib/bills";
import { prisma } from "@/lib/prisma";
import { safeRevalidatePaths } from "@/lib/revalidate";
import {
  adHocBillSchema,
  bulkGenerateBillsSchema,
  voidBillSchema,
  type AdHocBillInput,
  type BulkGenerateBillsInput,
  type VoidBillInput,
} from "@/lib/validators/bill";
import type { ActionResult, BulkGenerateBillsResult } from "@/types";

function parseIsoDate(dateStr: string): Date {
  // Append noon UTC if YYYY-MM-DD to avoid timezone day-shift issues
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return new Date(`${dateStr.trim()}T12:00:00.000Z`);
  }
  return new Date(dateStr);
}

/**
 * Idempotently generates MONTHLY bills for all ACTIVE subscribers within the caller's organization.
 */
export async function generateBulkMonthlyBills(
  input: BulkGenerateBillsInput
): Promise<ActionResult<BulkGenerateBillsResult>> {
  try {
    const { user: actor, organizationId } = await requireTenantAuth();
    const parsed = bulkGenerateBillsSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const { billingMonth } = parsed.data;
    const dueDate = parseIsoDate(parsed.data.dueDate);
    const yearMonthCompact = billingMonth.replace("-", "");
    const monthLabel = format(
      parse(billingMonth, "yyyy-MM", new Date()),
      "MMM yyyy"
    );

    const result = await prisma.$transaction(async (tx) => {
      const activeSubscribers = await tx.subscriber.findMany({
        where: {
          organizationId,
          status: SubscriberStatus.ACTIVE,
          isDeleted: false,
        },
        include: {
          package: { select: { monthlyPrice: true } },
        },
        orderBy: { createdAt: "asc" },
      });

      if (activeSubscribers.length === 0) {
        await createAuditLog(
          {
            organizationId,
            actorId: actor.id,
            action: "BULK_BILLS_GENERATED",
            entityType: "Bill",
            entityId: billingMonth,
            metadata: { billingMonth, createdCount: 0, skippedCount: 0 },
          },
          tx
        );
        return { billingMonth, createdCount: 0, skippedCount: 0 };
      }

      const existingBills = await tx.bill.findMany({
        where: {
          organizationId,
          billType: BillType.MONTHLY,
          billingMonth,
          status: { not: BillStatus.VOID },
        },
        select: { subscriberId: true },
      });

      const alreadyBilledIds = new Set(
        existingBills.map((b) => b.subscriberId)
      );
      const subscribersToBill = activeSubscribers.filter(
        (sub) => !alreadyBilledIds.has(sub.id)
      );
      const skippedCount = activeSubscribers.length - subscribersToBill.length;

      let createdCount = 0;

      if (subscribersToBill.length > 0) {
        let nextSeq = await getNextBillSequence(
          tx,
          organizationId,
          yearMonthCompact
        );

        const batchData = subscribersToBill.map((sub) => {
          const baseAmount = sub.customPrice ?? sub.package.monthlyPrice;
          const billNumber = formatBillNumber(yearMonthCompact, nextSeq);
          nextSeq += 1;

          return {
            organizationId,
            billNumber,
            subscriberId: sub.id,
            billType: BillType.MONTHLY,
            billingMonth,
            description: `Monthly Internet - ${monthLabel}`,
            baseAmount,
            extraCharges: new Prisma.Decimal(0),
            discount: new Prisma.Decimal(0),
            totalAmount: baseAmount,
            paidAmount: new Prisma.Decimal(0),
            status: BillStatus.UNPAID,
            dueDate,
            createdById: actor.id,
          };
        });

        const insertResult = await tx.bill.createMany({
          data: batchData,
          skipDuplicates: true,
        });
        createdCount = insertResult.count;
      }

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "BULK_BILLS_GENERATED",
          entityType: "Bill",
          entityId: billingMonth,
          metadata: { billingMonth, createdCount, skippedCount },
        },
        tx
      );

      return { billingMonth, createdCount, skippedCount };
    });

    safeRevalidatePaths([
      { path: "/bills" },
      { path: "/subscribers" },
      { path: "/" },
    ]);

    return { success: true, data: result };
  } catch (error) {
    return handleActionError(error, "Failed to generate bulk monthly bills.");
  }
}

/**
 * Creates a manual ad-hoc bill (e.g., installation, router, cable charges) for a subscriber in the caller's organization.
 */
export async function createAdHocBill(
  input: AdHocBillInput
): Promise<ActionResult<{ id: string; billNumber: string }>> {
  try {
    const { user: actor, organizationId } = await requireTenantAuth();
    const parsed = adHocBillSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const subscriber = await prisma.subscriber.findFirst({
      where: {
        id: parsed.data.subscriberId,
        organizationId,
        isDeleted: false,
      },
      select: { id: true, fullName: true },
    });

    if (!subscriber) {
      return {
        success: false,
        error: "Selected subscriber was not found.",
        fieldErrors: { subscriberId: ["Subscriber not found."] },
      };
    }

    const dueDate = parseIsoDate(parsed.data.dueDate);
    const billingMonth = parsed.data.billingMonth?.trim() || null;
    const yearMonthCompact = billingMonth
      ? billingMonth.replace("-", "")
      : format(dueDate, "yyyyMM");

    const baseAmount = new Prisma.Decimal(parsed.data.amount.toFixed(2));
    const discount = new Prisma.Decimal(
      (parsed.data.discount ?? 0).toFixed(2)
    );
    const totalAmount = baseAmount.minus(discount);

    const created = await prisma.$transaction(async (tx) => {
      const nextSeq = await getNextBillSequence(
        tx,
        organizationId,
        yearMonthCompact
      );
      const billNumber = formatBillNumber(yearMonthCompact, nextSeq);

      const bill = await tx.bill.create({
        data: {
          organizationId,
          billNumber,
          subscriberId: subscriber.id,
          billType: BillType.AD_HOC,
          billingMonth,
          description: parsed.data.description,
          baseAmount,
          extraCharges: new Prisma.Decimal(0),
          discount,
          totalAmount,
          paidAmount: new Prisma.Decimal(0),
          status: BillStatus.UNPAID,
          dueDate,
          createdById: actor.id,
        },
        select: { id: true, billNumber: true },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "AD_HOC_BILL_CREATED",
          entityType: "Bill",
          entityId: bill.id,
          metadata: {
            billNumber: bill.billNumber,
            subscriberId: subscriber.id,
            description: parsed.data.description,
            totalAmount: Number(totalAmount.toFixed(2)),
          },
        },
        tx
      );

      return bill;
    });

    safeRevalidatePaths([
      { path: "/bills" },
      { path: "/subscribers" },
      { path: `/subscribers/${subscriber.id}` },
      { path: "/" },
    ]);

    return { success: true, data: created };
  } catch (error) {
    return handleActionError(error, "Failed to create ad-hoc bill.");
  }
}

/**
 * Voids an unpaid bill (ADMIN only, strictly within the caller's organization).
 */
export async function voidBill(
  input: VoidBillInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    const parsed = voidBillSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const bill = await prisma.bill.findFirst({
      where: { id: parsed.data.billId, organizationId },
      select: {
        id: true,
        billNumber: true,
        subscriberId: true,
        status: true,
        paidAmount: true,
      },
    });

    if (!bill) {
      return { success: false, error: "Bill not found." };
    }

    if (bill.status === BillStatus.VOID) {
      return { success: false, error: "This bill is already voided." };
    }

    const activePaymentsCount = await prisma.payment.count({
      where: {
        billId: bill.id,
        organizationId,
        isVoided: false,
      },
    });

    if (activePaymentsCount > 0 || bill.paidAmount.gt(0)) {
      return {
        success: false,
        error:
          "Cannot void a bill that has active payments. Void the recorded payments first.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.bill.update({
        where: { id: bill.id },
        data: {
          status: BillStatus.VOID,
          voidReason: parsed.data.reason,
          voidedById: actor.id,
          voidedAt: new Date(),
        },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "BILL_VOIDED",
          entityType: "Bill",
          entityId: bill.id,
          metadata: {
            billNumber: bill.billNumber,
            reason: parsed.data.reason,
          },
        },
        tx
      );
    });

    safeRevalidatePaths([
      { path: "/bills" },
      { path: "/subscribers" },
      { path: `/subscribers/${bill.subscriberId}` },
      { path: "/" },
    ]);

    return { success: true, data: { id: bill.id } };
  } catch (error) {
    return handleActionError(error, "Failed to void bill.");
  }
}
