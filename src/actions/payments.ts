"use server";

import { BillStatus, Prisma } from "@prisma/client";
import { format } from "date-fns";
import { handleActionError, validationErrorResult } from "@/lib/action-utils";
import { createAuditLog } from "@/lib/audit";
import { requireTenantAdmin, requireTenantAuth } from "@/lib/auth-helpers";
import { formatReceiptNumber, getNextReceiptSequence } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { safeRevalidatePaths } from "@/lib/revalidate";
import {
  recordPaymentSchema,
  voidPaymentSchema,
  type RecordPaymentInput,
  type VoidPaymentInput,
} from "@/lib/validators/payment";
import type { ActionResult } from "@/types";

export interface RecordPaymentResult {
  id: string;
  receiptNumber: string;
  billId: string;
  subscriberId: string;
  newStatus: BillStatus;
  remainingBalance: number;
}

/**
 * Atomically records a payment against an UNPAID or PARTIAL bill in the caller's organization,
 * attributes collectedById to the authenticated session user, and updates bill balances.
 */
export async function recordPayment(
  input: RecordPaymentInput
): Promise<ActionResult<RecordPaymentResult>> {
  try {
    const { user: actor, organizationId } = await requireTenantAuth();
    const parsed = recordPaymentSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const amountDecimal = new Prisma.Decimal(parsed.data.amount.toFixed(2));
    const referenceNumber = parsed.data.referenceNumber?.trim() || null;
    const notes = parsed.data.notes?.trim() || null;

    const result = await prisma.$transaction(async (tx) => {
      const bill = await tx.bill.findFirst({
        where: { id: parsed.data.billId, organizationId },
      });

      if (!bill) {
        return { error: "Selected bill was not found." as const };
      }

      if (bill.status === BillStatus.VOID) {
        return {
          error: "Cannot record a payment against a voided bill." as const,
        };
      }

      if (bill.status === BillStatus.PAID) {
        return { error: "This bill is already fully paid." as const };
      }

      const remaining = bill.totalAmount.minus(bill.paidAmount);
      if (remaining.lte(0)) {
        return { error: "This bill has no remaining balance due." as const };
      }

      if (amountDecimal.gt(remaining)) {
        return {
          error: `Payment amount (${amountDecimal.toFixed(2)}) exceeds the remaining balance (${remaining.toFixed(2)}).` as const,
        };
      }

      const paidAt = new Date();
      const yearMonthCompact = format(paidAt, "yyyyMM");
      const seq = await getNextReceiptSequence(
        tx,
        organizationId,
        yearMonthCompact
      );
      const receiptNumber = formatReceiptNumber(yearMonthCompact, seq);

      const payment = await tx.payment.create({
        data: {
          organizationId,
          receiptNumber,
          billId: bill.id,
          subscriberId: bill.subscriberId,
          amount: amountDecimal,
          paymentMethod: parsed.data.method,
          referenceNumber,
          notes,
          collectedById: actor.id,
          paidAt,
        },
      });

      const newPaidAmount = bill.paidAmount.plus(amountDecimal);
      const newStatus = newPaidAmount.gte(bill.totalAmount)
        ? BillStatus.PAID
        : BillStatus.PARTIAL;

      await tx.bill.update({
        where: { id: bill.id },
        data: {
          paidAmount: newPaidAmount,
          status: newStatus,
        },
      });

      const newRemaining = bill.totalAmount.minus(newPaidAmount);

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "PAYMENT_RECORDED",
          entityType: "Payment",
          entityId: payment.id,
          metadata: {
            receiptNumber,
            billId: bill.id,
            billNumber: bill.billNumber,
            subscriberId: bill.subscriberId,
            amount: Number(amountDecimal.toFixed(2)),
            paymentMethod: parsed.data.method,
            referenceNumber,
            newBillStatus: newStatus,
          },
        },
        tx
      );

      return {
        data: {
          id: payment.id,
          receiptNumber,
          billId: bill.id,
          subscriberId: bill.subscriberId,
          newStatus,
          remainingBalance: Number(newRemaining.toFixed(2)),
        },
      };
    });

    if ("error" in result && result.error) {
      return { success: false, error: result.error };
    }

    safeRevalidatePaths([
      { path: "/payments" },
      { path: "/bills" },
      { path: "/" },
      { path: "/subscribers" },
      { path: `/subscribers/${result.data.subscriberId}` },
      { path: `/receipts/${result.data.id}/print` },
      { path: `/payments/${result.data.id}/receipt` },
    ]);

    return { success: true, data: result.data };
  } catch (error) {
    return handleActionError(error, "Failed to record payment.");
  }
}

/**
 * Voids an active payment (ADMIN only, strictly within the caller's organization)
 * and recalculates the linked bill's paidAmount and status.
 */
export async function voidPayment(
  input: VoidPaymentInput
): Promise<ActionResult<{ id: string; billId: string; billStatus: BillStatus }>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    const parsed = voidPaymentSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: { id: parsed.data.paymentId, organizationId },
        include: { bill: true },
      });

      if (!payment) {
        return { error: "Payment record not found." as const };
      }

      if (payment.isVoided) {
        return { error: "This payment has already been voided." as const };
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          isVoided: true,
          voidReason: parsed.data.reason,
          voidedById: actor.id,
          voidedAt: new Date(),
        },
      });

      const activeAgg = await tx.payment.aggregate({
        where: {
          billId: payment.billId,
          organizationId,
          isVoided: false,
        },
        _sum: { amount: true },
      });

      const recalculatedPaid = activeAgg._sum.amount ?? new Prisma.Decimal(0);

      let revertedStatus: BillStatus = payment.bill.status;
      if (payment.bill.status !== BillStatus.VOID) {
        if (recalculatedPaid.lte(0)) {
          revertedStatus = BillStatus.UNPAID;
        } else if (recalculatedPaid.lt(payment.bill.totalAmount)) {
          revertedStatus = BillStatus.PARTIAL;
        } else {
          revertedStatus = BillStatus.PAID;
        }
      }

      await tx.bill.update({
        where: { id: payment.billId },
        data: {
          paidAmount: recalculatedPaid,
          status: revertedStatus,
        },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "PAYMENT_VOIDED",
          entityType: "Payment",
          entityId: payment.id,
          metadata: {
            receiptNumber: payment.receiptNumber,
            billId: payment.billId,
            billNumber: payment.bill.billNumber,
            subscriberId: payment.subscriberId,
            amount: Number(payment.amount.toFixed(2)),
            reason: parsed.data.reason,
            recalculatedPaidAmount: Number(recalculatedPaid.toFixed(2)),
            revertedBillStatus: revertedStatus,
          },
        },
        tx
      );

      return {
        data: {
          id: payment.id,
          billId: payment.billId,
          subscriberId: payment.subscriberId,
          billStatus: revertedStatus,
        },
      };
    });

    if ("error" in result && result.error) {
      return { success: false, error: result.error };
    }

    safeRevalidatePaths([
      { path: "/payments" },
      { path: "/bills" },
      { path: "/" },
      { path: "/subscribers" },
      { path: `/subscribers/${result.data.subscriberId}` },
      { path: `/receipts/${result.data.id}/print` },
      { path: `/payments/${result.data.id}/receipt` },
    ]);

    return {
      success: true,
      data: {
        id: result.data.id,
        billId: result.data.billId,
        billStatus: result.data.billStatus,
      },
    };
  } catch (error) {
    return handleActionError(error, "Failed to void payment.");
  }
}
