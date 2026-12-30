import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AreasManager } from "@/components/areas/AreasManager";
import {
  getForceLogoutRedirectUrl,
  requireTenantAdmin,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import type { AreaItem } from "@/types";

async function AreasLoader() {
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

  const areas = await prisma.area.findMany({
    where: { organizationId },
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: { subscribers: true },
      },
    },
  });

  const serialized: AreaItem[] = areas.map((area) => ({
    id: area.id,
    name: area.name,
    description: area.description,
    isActive: area.isActive,
    subscribersCount: area._count.subscribers,
    createdAt: area.createdAt.toISOString(),
  }));

  return <AreasManager initialAreas={serialized} />;
}

export default function AreasPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <AreasLoader />
    </Suspense>
  );
}
