import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import type { CompanySettingData } from "@/types";

async function SettingsLoader() {
  try {
    await requireRole([Role.ADMIN]);
  } catch {
    redirect("/");
  }

  const setting = await prisma.companySetting.findUnique({
    where: { id: "default" },
  });

  const initialSettings: CompanySettingData = {
    id: setting?.id ?? "default",
    ispName: setting?.ispName ?? "FastNet ISP",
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
