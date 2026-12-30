import crypto from "node:crypto";

export type ImpersonationTokenPayload =
  | {
      type: "START_IMPERSONATION";
      superAdminId: string;
      targetUserId: string;
      originOrganizationId: string;
      exp: number;
    }
  | {
      type: "STOP_IMPERSONATION";
      superAdminId: string;
      exp: number;
    };

const DEFAULT_TTL_MS = 60 * 1000; // 60 seconds

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error(
      "AUTH_SECRET is missing or too short for impersonation token signing."
    );
  }
  return secret;
}

/**
 * Signs a short-lived HMAC-SHA256 handoff token for server-verified impersonation transitions.
 */
export function createImpersonationToken(
  payload:
    | Omit<
        Extract<ImpersonationTokenPayload, { type: "START_IMPERSONATION" }>,
        "exp"
      >
    | Omit<
        Extract<ImpersonationTokenPayload, { type: "STOP_IMPERSONATION" }>,
        "exp"
      >,
  ttlMs = DEFAULT_TTL_MS
): string {
  const fullPayload: ImpersonationTokenPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const encodedPayload = Buffer.from(
    JSON.stringify(fullPayload),
    "utf8"
  ).toString("base64url");
  const signature = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encodedPayload)
    .digest("base64url");

  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies an HMAC-SHA256 impersonation handoff token and returns its payload or null.
 */
export function verifyImpersonationToken(
  token: string
): ImpersonationTokenPayload | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  let expectedSignature: string;
  try {
    expectedSignature = crypto
      .createHmac("sha256", getSigningSecret())
      .update(encodedPayload)
      .digest("base64url");
  } catch {
    return null;
  }

  const providedBuf = Buffer.from(providedSignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as ImpersonationTokenPayload;

    if (
      !parsed ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now() ||
      typeof parsed.superAdminId !== "string" ||
      !parsed.superAdminId
    ) {
      return null;
    }

    if (
      parsed.type === "START_IMPERSONATION" &&
      typeof parsed.targetUserId === "string" &&
      parsed.targetUserId &&
      typeof parsed.originOrganizationId === "string" &&
      parsed.originOrganizationId
    ) {
      return parsed;
    }

    if (parsed.type === "STOP_IMPERSONATION") {
      return parsed;
    }

    return null;
  } catch {
    return null;
  }
}
