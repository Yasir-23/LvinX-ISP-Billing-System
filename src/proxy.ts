import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authConfig, isAdminOnlyRoute } from "@/auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Next.js 16 Proxy for route authentication and role-based access redirects.
 * Note: Server Actions and Route Handlers still enforce requireAuth/requireRole independently.
 */
export const proxy = auth((req) => {
  const { nextUrl } = req;
  const pathname = nextUrl.pathname;
  const session = req.auth;
  const isLoggedIn = Boolean(session?.user);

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

  // Redirect authenticated staff away from /login
  if (pathname === "/login") {
    if (isLoggedIn) {
      return NextResponse.redirect(new URL("/", nextUrl));
    }
    return NextResponse.next();
  }

  // Redirect unauthenticated users to /login for all protected pages
  if (!isLoggedIn) {
    return NextResponse.redirect(new URL("/login", nextUrl));
  }

  // Restrict Admin-only routes from CASHIER users
  if (isAdminOnlyRoute(pathname) && session?.user?.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/", nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
