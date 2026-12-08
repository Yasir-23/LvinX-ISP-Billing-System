import type { Role } from "@prisma/client";
import type { NextAuthConfig } from "next-auth";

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

export function isAdminOnlyRoute(pathname: string): boolean {
  return ADMIN_ONLY_ROUTES.some(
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
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
