"use server";

import { Role } from "@prisma/client";
import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { normalizeLoginIdentifier } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Please enter your email address or phone number."),
  password: z.string().min(1, "Please enter your password."),
});

export interface LoginActionState {
  error?: string;
}

/**
 * Authenticates a staff user with email or phone + password via Auth.js v5
 * and redirects SUPER_ADMIN directly to /super-admin or tenant staff to /.
 */
export async function loginAction(
  _prevState: LoginActionState | undefined,
  formData: FormData
): Promise<LoginActionState | undefined> {
  const parsed = loginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return { error: firstIssue?.message ?? "Invalid login details." };
  }

  const normalized = normalizeLoginIdentifier(parsed.data.identifier);
  const candidate = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalized }, { phone: normalized }],
    },
    select: { role: true },
  });

  const redirectTo =
    candidate?.role === Role.SUPER_ADMIN ? "/super-admin" : "/";

  try {
    await signIn("credentials", {
      identifier: parsed.data.identifier,
      password: parsed.data.password,
      redirectTo,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin") {
        return {
          error:
            "Invalid email/phone or password, or your staff account has been deactivated.",
        };
      }
      return {
        error: "Unable to sign in right now. Please try again.",
      };
    }
    // Re-throw Next.js redirect errors and unexpected failures
    throw error;
  }

  return undefined;
}

/**
 * Signs out the current staff user and redirects to /login.
 */
export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}
