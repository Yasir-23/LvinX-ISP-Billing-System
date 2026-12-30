import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PackagesManager } from "@/components/packages/PackagesManager";
import {
  getForceLogoutRedirectUrl,
  requireTenantAdmin,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import type { PackageItem } from "@/types";

async function PackagesLoader() {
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

  const [packages, setting] = await Promise.all([
    prisma.package.findMany({
      where: { organizationId },
      orderBy: { monthlyPrice: "asc" },
      include: {
        _count: {
          select: { subscribers: true },
        },
      },
    }),
    prisma.companySetting.findUnique({
      where: { organizationId },
      select: { currencySymbol: true },
    }),
  ]);

  const serialized: PackageItem[] = packages.map((pkg) => ({
    id: pkg.id,
    name: pkg.name,
    speedLabel: pkg.speedLabel,
    monthlyPrice: Number(pkg.monthlyPrice.toFixed(2)),
    isActive: pkg.isActive,
    subscribersCount: pkg._count.subscribers,
    createdAt: pkg.createdAt.toISOString(),
  }));

  return (
    <PackagesManager
      initialPackages={serialized}
      currencySymbol={setting?.currencySymbol ?? "PKR"}
    />
  );
}

export default function PackagesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <PackagesLoader />
    </Suspense>
  );
}
