import { NextRequest, NextResponse } from "next/server";

const ALLOWED_REASONS = new Set([
  "deactivated",
  "org_suspended",
  "session_invalid",
  "timeout",
]);

const KNOWN_AUTH_COOKIE_NAMES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
  "authjs.callback-url",
  "__Secure-authjs.callback-url",
  "authjs.csrf-token",
  "__Host-authjs.csrf-token",
  "next-auth.session-token",
  "__Secure-next-auth.session-token",
];

/**
 * Clears Auth.js session cookies server-side and redirects cleanly to /login?reason=...
 * Prevents redirect loops when a user is deactivated or their organization is suspended
 * while an existing JWT cookie is still stored in the browser.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const rawReason = request.nextUrl.searchParams.get("reason")?.trim() ?? "";
  const safeReason = ALLOWED_REASONS.has(rawReason)
    ? rawReason
    : "session_invalid";

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("reason", safeReason);

  const response = NextResponse.redirect(loginUrl, 307);

  const cookiesToClear = new Set<string>(KNOWN_AUTH_COOKIE_NAMES);
  for (const cookie of request.cookies.getAll()) {
    if (
      cookie.name.startsWith("authjs.") ||
      cookie.name.startsWith("__Secure-authjs.") ||
      cookie.name.startsWith("__Host-authjs.") ||
      cookie.name.startsWith("next-auth.") ||
      cookie.name.startsWith("__Secure-next-auth.")
    ) {
      cookiesToClear.add(cookie.name);
    }
  }

  for (const name of cookiesToClear) {
    const isSecurePrefix =
      name.startsWith("__Secure-") || name.startsWith("__Host-");
    response.cookies.set(name, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
      sameSite: "lax",
      ...(isSecurePrefix ? { secure: true } : {}),
    });
  }

  return response;
}
