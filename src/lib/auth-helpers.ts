import type { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { ADMIN_ONLY_ROUTES, isAdminOnlyRoute } from "@/auth.config";
import { prisma } from "@/lib/prisma";

export { ADMIN_ONLY_ROUTES, isAdminOnlyRoute };

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
}

export class UnauthorizedError extends Error {
  readonly statusCode = 401;

  constructor(message = "Unauthorized: Authentication required.") {
    super(message);
    this.name = "UnauthorizedError";
  }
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
 * Returns the authenticated user payload or null if invalid or inactive.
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
  });

  if (!user || !user.isActive) {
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
  };
}

/**
 * Ensures an active authenticated staff session exists and the user remains active in DB.
 */
export async function requireAuth(): Promise<AuthenticatedUser> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new UnauthorizedError();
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
    },
  });

  if (!dbUser || !dbUser.isActive) {
    throw new UnauthorizedError(
      "Unauthorized: Staff account is inactive or no longer exists."
    );
  }

  return {
    id: dbUser.id,
    name: dbUser.fullName,
    email: dbUser.email,
    phone: dbUser.phone,
    role: dbUser.role,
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
