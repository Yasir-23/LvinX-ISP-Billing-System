import { Prisma } from "@prisma/client";
import { z } from "zod";
import { ForbiddenError, UnauthorizedError } from "@/lib/auth-helpers";
import type { ActionResult } from "@/types";

/**
 * Formats Zod validation issues into a standard ActionResult failure payload.
 */
export function validationErrorResult(error: z.ZodError): ActionResult<never> {
  const flattened = z.flattenError(error);
  const firstMessage =
    error.issues[0]?.message ?? "Please check the highlighted form fields.";

  const fieldErrors: Record<string, string[]> = {};
  for (const [key, messages] of Object.entries(flattened.fieldErrors)) {
    if (Array.isArray(messages) && messages.length > 0) {
      fieldErrors[key] = messages;
    }
  }

  return {
    success: false,
    error: firstMessage,
    fieldErrors,
  };
}

/**
 * Normalizes auth, RBAC, and Prisma errors into safe ActionResult error messages.
 */
export function handleActionError(
  error: unknown,
  fallbackMessage: string
): ActionResult<never> {
  if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
    return { success: false, error: error.message };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const targetStr = `${JSON.stringify(error.meta ?? {})} ${error.message}`;

      if (targetStr.includes("pppoeUsername")) {
        return {
          success: false,
          error: "A subscriber with this PPPoE username already exists.",
          fieldErrors: {
            pppoeUsername: ["This PPPoE username is already assigned."],
          },
        };
      }
      if (targetStr.includes("email")) {
        return {
          success: false,
          error: "A staff account with this email address already exists.",
          fieldErrors: { email: ["This email address is already in use."] },
        };
      }
      if (targetStr.includes("phone")) {
        return {
          success: false,
          error: "A staff account with this phone number already exists.",
          fieldErrors: { phone: ["This phone number is already in use."] },
        };
      }
      if (targetStr.includes("slug")) {
        return {
          success: false,
          error: "An organization with this slug already exists.",
          fieldErrors: { slug: ["This slug is already in use."] },
        };
      }
      if (targetStr.includes("name")) {
        return {
          success: false,
          error: "A record with this name already exists.",
          fieldErrors: { name: ["This name is already taken."] },
        };
      }
      return {
        success: false,
        error: "A duplicate record already exists.",
      };
    }

    if (error.code === "P2025") {
      return { success: false, error: "The requested record was not found." };
    }
  }

  return { success: false, error: fallbackMessage };
}
