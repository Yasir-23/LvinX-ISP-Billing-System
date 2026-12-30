import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SettingsForm } from "@/components/settings/SettingsForm";
import {
  getForceLogoutRedirectUrl,
  requireTenantAdmin,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import type { CompanySettingData } from "@/types";

async function SettingsLoader() {
  let organizationId: string;
  try {
    const ctx = await requireTenantAdmin();
    organizationId = ctx.organizationId;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect(getForceLogoutRedirectUrl(error));
    }
    redirect("/");
  }

  const setting = await prisma.companySetting.findUnique({
    where: { organizationId },
  });

  const initialSettings: CompanySettingData = {
    id: setting?.id ?? "",
    ispName: setting?.ispName ?? "My ISP",
    phone: setting?.phone ?? null,
    address: setting?.address ?? null,
    currencySymbol: setting?.currencySymbol ?? "PKR",
    receiptFooter: setting?.receiptFooter ?? null,
  };

  return <SettingsForm initialSettings={initialSettings} />;
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-80 max-w-2xl animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <SettingsLoader />
    </Suspense>
  );
}
