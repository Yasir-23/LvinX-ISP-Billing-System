import { z } from "zod";

export const createOrganizationSchema = z.object({
  ispName: z
    .string()
    .trim()
    .min(2, "ISP name must be at least 2 characters.")
    .max(120, "ISP name must be at most 120 characters."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug must be at least 2 characters.")
    .max(60, "Slug must be at most 60 characters.")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain only lowercase letters, numbers, and hyphens (e.g., fastnet-isp)."
    ),
  currencySymbol: z
    .string()
    .trim()
    .min(1, "Currency symbol is required.")
    .max(10, "Currency symbol must be at most 10 characters.")
    .default("Rs."),
  adminName: z
    .string()
    .trim()
    .min(2, "Admin name must be at least 2 characters.")
    .max(100, "Admin name must be at most 100 characters."),
  adminEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid admin email address."),
  adminPhone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters.")
    .max(20, "Phone number must be at most 20 characters.")
    .optional()
    .or(z.literal("")),
  adminPassword: z
    .string()
    .min(6, "Admin password must be at least 6 characters.")
    .max(100, "Admin password must be at most 100 characters."),
});

export type CreateOrganizationInput = z.input<typeof createOrganizationSchema>;

export const createOrganizationAdminSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be at most 100 characters."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address."),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters.")
    .max(20, "Phone number must be at most 20 characters.")
    .optional()
    .or(z.literal("")),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters.")
    .max(100, "Password must be at most 100 characters."),
  isActive: z.boolean().optional(),
});

export type CreateOrganizationAdminInput = z.input<
  typeof createOrganizationAdminSchema
>;

export const resetOrganizationUserPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(6, "New password must be at least 6 characters.")
    .max(100, "Password must be at most 100 characters."),
});
