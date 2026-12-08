import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { StaffManager } from "@/components/staff/StaffManager";
import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import type { StaffItem } from "@/types";

async function StaffLoader() {
  let actor;
  try {
    actor = await requireRole([Role.ADMIN]);
  } catch {
    redirect("/");
  }

  const users = await prisma.user.findMany({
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

  return <StaffManager initialStaff={serialized} currentUserId={actor.id} />;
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
