import type { Role } from "@prisma/client";
import type { NextAuthConfig } from "next-auth";
import type { ImpersonatorInfo } from "@/types/next-auth";

/**
 * Admin-only route prefixes blocked for CASHIER users in proxy navigation.
 */
export const ADMIN_ONLY_ROUTES = [
  "/staff",
  "/settings",
  "/audit-logs",
  "/areas",
  "/packages",
] as const;

/**
 * Super-Admin-only route prefixes.
 */
export const SUPER_ADMIN_ONLY_ROUTES = ["/super-admin"] as const;

/**
 * Tenant operational and admin routes (plus "/") that SUPER_ADMIN is redirected away from.
 */
export const TENANT_ROUTES = [
  "/subscribers",
  "/bills",
  "/payments",
  "/reports",
  "/areas",
  "/packages",
  "/staff",
  "/settings",
  "/audit-logs",
  "/receipts",
] as const;

export function isAdminOnlyRoute(pathname: string): boolean {
  return ADMIN_ONLY_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

export function isSuperAdminRoute(pathname: string): boolean {
  return SUPER_ADMIN_ONLY_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

export function isTenantRoute(pathname: string): boolean {
  if (pathname === "/") return true;
  return TENANT_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

/**
 * Edge-safe Auth.js configuration (no Prisma or Node-only imports).
 * Shared between `src/auth.ts` and `src/proxy.ts`.
 */
export const authConfig = {
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60, // 24 hours
  },
  jwt: {
    maxAge: 24 * 60 * 60, // 24 hours
  },
  pages: {
    signIn: "/login",
  },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.email = user.email ?? null;
        token.phone = user.phone ?? null;
        token.role = user.role;
        token.organizationId = user.organizationId ?? null;
        token.organizationName = user.organizationName ?? null;
        token.impersonatedBy = user.impersonatedBy ?? null;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? token.sub ?? "";
        session.user.name = (token.name as string) ?? "";
        session.user.email = typeof token.email === "string" ? token.email : "";
        session.user.phone = (token.phone as string | null) ?? null;
        session.user.role = token.role as Role;
        session.user.organizationId =
          (token.organizationId as string | null) ?? null;
        session.user.organizationName =
          (token.organizationName as string | null) ?? null;
        session.user.impersonatedBy =
          (token.impersonatedBy as ImpersonatorInfo | null | undefined) ?? null;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
