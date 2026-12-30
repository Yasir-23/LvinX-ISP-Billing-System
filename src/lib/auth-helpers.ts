import { OrganizationStatus, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import {
  ADMIN_ONLY_ROUTES,
  SUPER_ADMIN_ONLY_ROUTES,
  TENANT_ROUTES,
  isAdminOnlyRoute,
  isSuperAdminRoute,
  isTenantRoute,
} from "@/auth.config";
import { prisma } from "@/lib/prisma";
import type { ImpersonatorInfo } from "@/types/next-auth";

export {
  ADMIN_ONLY_ROUTES,
  SUPER_ADMIN_ONLY_ROUTES,
  TENANT_ROUTES,
  isAdminOnlyRoute,
  isSuperAdminRoute,
  isTenantRoute,
};

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  organizationId: string | null;
  organizationName: string | null;
  impersonatedBy: ImpersonatorInfo | null;
}

export interface TenantAuthContext {
  user: AuthenticatedUser;
  organizationId: string;
}

export type UnauthorizedReasonCode =
  | "UNAUTHENTICATED"
  | "DEACTIVATED"
  | "ORG_SUSPENDED";

export class UnauthorizedError extends Error {
  readonly statusCode = 401;
  readonly reasonCode: UnauthorizedReasonCode;

  constructor(
    message = "Unauthorized: Authentication required.",
    reasonCode: UnauthorizedReasonCode = "UNAUTHENTICATED"
  ) {
    super(message);
    this.name = "UnauthorizedError";
    this.reasonCode = reasonCode;
  }
}

/**
 * Maps an auth failure into the force-logout URL so stale JWT cookies are cleared before /login.
 */
export function getForceLogoutRedirectUrl(error?: unknown): string {
  if (error instanceof UnauthorizedError) {
    if (error.reasonCode === "DEACTIVATED") {
      return "/api/auth/force-logout?reason=deactivated";
    }
    if (error.reasonCode === "ORG_SUSPENDED") {
      return "/api/auth/force-logout?reason=org_suspended";
    }
  }
  return "/api/auth/force-logout?reason=session_invalid";
}

export class ForbiddenError extends Error {
  readonly statusCode = 403;

  constructor(message = "Forbidden: Insufficient permissions.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function normalizeLoginIdentifier(identifier: string): string {
  const trimmed = identifier.trim();
  return trimmed.includes("@") ? trimmed.toLowerCase() : trimmed;
}

/**
 * Verifies a staff member's email or phone identifier and password against PostgreSQL.
 * Enforces active organization status for non-SUPER_ADMIN users.
 */
export async function verifyCredentials(
  identifier: string,
  password: string
): Promise<AuthenticatedUser | null> {
  if (!identifier || !password) {
    return null;
  }

  const normalized = normalizeLoginIdentifier(identifier);
  if (!normalized) {
    return null;
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalized }, { phone: normalized }],
    },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          status: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    return null;
  }

  if (
    user.role !== Role.SUPER_ADMIN &&
    (!user.organizationId ||
      user.organization?.status !== OrganizationStatus.ACTIVE)
  ) {
    return null;
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    return null;
  }

  return {
    id: user.id,
    name: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    organizationId:
      user.role === Role.SUPER_ADMIN ? null : (user.organizationId ?? null),
    organizationName:
      user.role === Role.SUPER_ADMIN
        ? null
        : (user.organization?.name ?? null),
    impersonatedBy: null,
  };
}

/**
 * Ensures an active authenticated staff session exists, user remains active in DB,
 * non-SUPER_ADMIN users belong to an ACTIVE organization, and any impersonator remains an active SUPER_ADMIN.
 */
export async function requireAuth(): Promise<AuthenticatedUser> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new UnauthorizedError(
      "Unauthorized: Authentication required.",
      "UNAUTHENTICATED"
    );
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      organizationId: true,
      organization: {
        select: {
          id: true,
          name: true,
          status: true,
        },
      },
    },
  });

  if (!dbUser || !dbUser.isActive) {
    throw new UnauthorizedError(
      "Unauthorized: Staff account is inactive or no longer exists.",
      "DEACTIVATED"
    );
  }

  if (
    dbUser.role !== Role.SUPER_ADMIN &&
    (!dbUser.organizationId ||
      dbUser.organization?.status !== OrganizationStatus.ACTIVE)
  ) {
    throw new UnauthorizedError(
      "Unauthorized: Organization is inactive or suspended.",
      "ORG_SUSPENDED"
    );
  }

  let impersonatedBy: ImpersonatorInfo | null =
    session.user.impersonatedBy ?? null;

  if (impersonatedBy) {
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
      throw new UnauthorizedError(
        "Unauthorized: Super Admin impersonation session is no longer valid.",
        "DEACTIVATED"
      );
    }

    impersonatedBy = {
      id: superAdmin.id,
      name: superAdmin.fullName,
      email: superAdmin.email,
      originOrganizationId: impersonatedBy.originOrganizationId ?? null,
    };
  }

  return {
    id: dbUser.id,
    name: dbUser.fullName,
    email: dbUser.email,
    phone: dbUser.phone,
    role: dbUser.role,
    organizationId:
      dbUser.role === Role.SUPER_ADMIN
        ? null
        : (dbUser.organizationId ?? null),
    organizationName:
      dbUser.role === Role.SUPER_ADMIN
        ? null
        : (dbUser.organization?.name ?? null),
    impersonatedBy,
  };
}

/**
 * Enforces that an authenticated staff user holds one of the allowed roles.
 */
export async function requireRole(
  allowedRoles: readonly Role[]
): Promise<AuthenticatedUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    throw new ForbiddenError();
  }
  return user;
}

/**
 * Ensures the caller is an authenticated platform SUPER_ADMIN.
 */
export async function requireSuperAdmin(): Promise<AuthenticatedUser> {
  const user = await requireAuth();
  if (user.role !== Role.SUPER_ADMIN) {
    throw new ForbiddenError("Forbidden: Super Admin access required.");
  }
  return user;
}

/**
 * Ensures the caller is an authenticated tenant user (ADMIN or CASHIER)
 * belonging to an ACTIVE organization.
 */
export async function requireTenantAuth(): Promise<TenantAuthContext> {
  const user = await requireAuth();
  if (
    (user.role !== Role.ADMIN && user.role !== Role.CASHIER) ||
    !user.organizationId
  ) {
    throw new ForbiddenError("Forbidden: Tenant staff access required.");
  }
  return {
    user,
    organizationId: user.organizationId,
  };
}

/**
 * Ensures the caller is an authenticated tenant ADMIN belonging to an ACTIVE organization.
 */
export async function requireTenantAdmin(): Promise<TenantAuthContext> {
  const context = await requireTenantAuth();
  if (context.user.role !== Role.ADMIN) {
    throw new ForbiddenError("Forbidden: Organization Admin access required.");
  }
  return context;
}
