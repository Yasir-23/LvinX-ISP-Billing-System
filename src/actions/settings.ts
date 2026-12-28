"use server";

import { handleActionError, validationErrorResult } from "@/lib/action-utils";
import { createAuditLog } from "@/lib/audit";
import { requireTenantAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { safeRevalidatePaths } from "@/lib/revalidate";
import {
  companySettingSchema,
  type CompanySettingInput,
} from "@/lib/validators/master-data";
import type { ActionResult, CompanySettingData } from "@/types";

export async function updateCompanySettings(
  input: CompanySettingInput
): Promise<ActionResult<CompanySettingData>> {
  try {
    const { user: actor, organizationId } = await requireTenantAdmin();
    const parsed = companySettingSchema.safeParse(input);
    if (!parsed.success) {
      return validationErrorResult(parsed.error);
    }

    const phone = parsed.data.phone?.trim() || null;
    const address = parsed.data.address?.trim() || null;
    const receiptFooter = parsed.data.receiptFooter?.trim() || null;

    const setting = await prisma.$transaction(async (tx) => {
      const saved = await tx.companySetting.upsert({
        where: { organizationId },
        update: {
          ispName: parsed.data.ispName,
          phone,
          address,
          currencySymbol: parsed.data.currencySymbol,
          receiptFooter,
        },
        create: {
          organizationId,
          ispName: parsed.data.ispName,
          phone,
          address,
          currencySymbol: parsed.data.currencySymbol,
          receiptFooter,
        },
      });

      await createAuditLog(
        {
          organizationId,
          actorId: actor.id,
          action: "SETTINGS_UPDATED",
          entityType: "CompanySetting",
          entityId: saved.id,
          metadata: {
            ispName: saved.ispName,
            currencySymbol: saved.currencySymbol,
          },
        },
        tx
      );

      return saved;
    });

    safeRevalidatePaths([
      { path: "/", type: "layout" },
      { path: "/" },
      { path: "/settings" },
      { path: "/packages" },
    ]);

    return {
      success: true,
      data: {
        id: setting.id,
        ispName: setting.ispName,
        phone: setting.phone,
        address: setting.address,
        currencySymbol: setting.currencySymbol,
        receiptFooter: setting.receiptFooter,
      },
    };
  } catch (error) {
    return handleActionError(error, "Failed to update company settings.");
  }
}
