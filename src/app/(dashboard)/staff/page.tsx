import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { StaffManager } from "@/components/staff/StaffManager";
import {
  getForceLogoutRedirectUrl,
  requireTenantAdmin,
  UnauthorizedError,
} from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import type { StaffItem } from "@/types";

async function StaffLoader() {
  let actorId: string;
  let organizationId: string;
  try {
    const ctx = await requireTenantAdmin();
    actorId = ctx.user.id;
    organizationId = ctx.organizationId;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect(getForceLogoutRedirectUrl(error));
    }
    redirect("/");
  }

  const users = await prisma.user.findMany({
    where: {
      organizationId,
      role: { in: [Role.ADMIN, Role.CASHIER] },
    },
    orderBy: [{ role: "asc" }, { fullName: "asc" }],
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  const serialized: StaffItem[] = users.map((user) => ({
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  }));

  return <StaffManager initialStaff={serialized} currentUserId={actorId} />;
}

export default function StaffPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <StaffLoader />
    </Suspense>
  );
}
