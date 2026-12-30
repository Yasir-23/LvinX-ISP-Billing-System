import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { auth, signIn } from "@/auth";
import { createAuditLog } from "@/lib/audit";
import { createImpersonationToken } from "@/lib/impersonation";
import { prisma } from "@/lib/prisma";

/**
 * Ends an active Super Admin impersonation session, verifies the original SUPER_ADMIN
 * is still active, logs IMPERSONATION_END, and restores the SUPER_ADMIN session cookie.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await auth();
  const impersonatedBy = session?.user?.impersonatedBy;

  if (!session?.user?.id || !impersonatedBy?.id) {
    return NextResponse.json(
      { error: "No active impersonation session found." },
      { status: 403 }
    );
  }

  const superAdmin = await prisma.user.findUnique({
    where: { id: impersonatedBy.id },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  if (
    !superAdmin ||
    !superAdmin.isActive ||
    superAdmin.role !== Role.SUPER_ADMIN
  ) {
    return NextResponse.json(
      { error: "Original Super Admin account is inactive or unauthorized." },
      { status: 403 }
    );
  }

  const originOrgId =
    impersonatedBy.originOrganizationId ?? session.user.organizationId ?? null;

  if (originOrgId) {
    await createAuditLog({
      organizationId: originOrgId,
      actorId: superAdmin.id,
      action: "IMPERSONATION_END",
      entityType: "User",
      entityId: session.user.id,
      metadata: {
        superAdminId: superAdmin.id,
        superAdminEmail: superAdmin.email,
        targetUserId: session.user.id,
        targetEmail: session.user.email,
        targetRole: session.user.role,
      },
    });
  }

  const stopToken = createImpersonationToken({
    type: "STOP_IMPERSONATION",
    superAdminId: superAdmin.id,
  });

  await signIn("impersonation", {
    token: stopToken,
    redirect: false,
  });

  const redirectTo = originOrgId
    ? `/super-admin/organizations/${originOrgId}`
    : "/super-admin";

  const acceptHeader = request.headers.get("accept") ?? "";
  if (acceptHeader.includes("application/json")) {
    return NextResponse.json({ success: true, redirectTo });
  }

  return NextResponse.redirect(new URL(redirectTo, request.url), 303);
}
