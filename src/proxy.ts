import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import {
  authConfig,
  isAdminOnlyRoute,
  isSuperAdminRoute,
  isTenantRoute,
} from "@/auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Next.js 16 Proxy for route authentication and 3-tier role-based redirects.
 * Note: Server Actions and Route Handlers still enforce auth/tenant helpers independently.
 */
export const proxy = auth((req) => {
  const { nextUrl } = req;
  const pathname = nextUrl.pathname;
  const session = req.auth;
  const isLoggedIn = Boolean(session?.user);
  const role = session?.user?.role;

  // Always allow Auth.js API endpoints
  if (pathname.startsWith("/api/auth")) {
    return NextResponse.next();
  }

  // Protect non-auth API routes with 401 JSON when unauthenticated
  if (pathname.startsWith("/api")) {
    if (!isLoggedIn) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  // Redirect authenticated users away from /login based on role,
  // unless an explicit ?reason= param (e.g. session_invalid/deactivated) is present.
  if (pathname === "/login") {
    if (isLoggedIn && !nextUrl.searchParams.has("reason")) {
      const target = role === "SUPER_ADMIN" ? "/super-admin" : "/";
      return NextResponse.redirect(new URL(target, nextUrl));
    }
    return NextResponse.next();
  }

  // Redirect unauthenticated users to /login for all protected pages
  if (!isLoggedIn) {
    return NextResponse.redirect(new URL("/login", nextUrl));
  }

  // /super-admin and /super-admin/* are strictly for SUPER_ADMIN
  if (isSuperAdminRoute(pathname)) {
    if (role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/", nextUrl));
    }
    return NextResponse.next();
  }

  // Redirect SUPER_ADMIN away from "/" and tenant routes into /super-admin
  if (role === "SUPER_ADMIN" && isTenantRoute(pathname)) {
    return NextResponse.redirect(new URL("/super-admin", nextUrl));
  }

  // Restrict tenant Admin-only routes from CASHIER users
  if (isAdminOnlyRoute(pathname) && role !== "ADMIN") {
    return NextResponse.redirect(new URL("/", nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
