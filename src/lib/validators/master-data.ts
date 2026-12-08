import { z } from "zod";

export const areaSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Area name must be at least 2 characters.")
    .max(80, "Area name must be at most 80 characters."),
  description: z
    .string()
    .trim()
    .max(255, "Description must be at most 255 characters.")
    .optional()
    .or(z.literal("")),
  isActive: z.boolean().optional(),
});

export type AreaInput = z.infer<typeof areaSchema>;

export const packageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Package name must be at least 2 characters.")
    .max(80, "Package name must be at most 80 characters."),
  speedLabel: z
    .string()
    .trim()
    .min(1, "Speed label is required (e.g., 20 Mbps).")
    .max(40, "Speed label must be at most 40 characters."),
  monthlyPrice: z
    .number({ message: "Monthly price must be a valid number." })
    .finite("Monthly price must be finite.")
    .positive("Monthly price must be greater than 0.")
    .max(9999999.99, "Monthly price exceeds maximum allowed value."),
  isActive: z.boolean().optional(),
});

export type PackageInput = z.infer<typeof packageSchema>;

const staffBaseFields = {
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be at most 100 characters."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .transform((value) => value.toLowerCase())
    .optional()
    .or(z.literal("")),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters.")
    .max(20, "Phone number must be at most 20 characters.")
    .optional()
    .or(z.literal("")),
  role: z.enum(["ADMIN", "CASHIER"]).optional(),
  isActive: z.boolean(),
};

export const createStaffSchema = z
  .object({
    ...staffBaseFields,
    password: z
      .string()
      .min(6, "Password must be at least 6 characters.")
      .max(100, "Password must be at most 100 characters."),
  })
  .superRefine((data, ctx) => {
    const hasEmail = Boolean(data.email && data.email.trim().length > 0);
    const hasPhone = Boolean(data.phone && data.phone.trim().length > 0);
    if (!hasEmail && !hasPhone) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Provide at least an email address or a phone number.",
      });
    }
  });

export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = z
  .object({
    ...staffBaseFields,
    id: z.string().min(1, "Staff ID is required."),
    password: z
      .string()
      .min(6, "New password must be at least 6 characters.")
      .max(100, "Password must be at most 100 characters.")
      .optional()
      .or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    const hasEmail = Boolean(data.email && data.email.trim().length > 0);
    const hasPhone = Boolean(data.phone && data.phone.trim().length > 0);
    if (!hasEmail && !hasPhone) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Provide at least an email address or a phone number.",
      });
    }
  });

export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const companySettingSchema = z.object({
  ispName: z
    .string()
    .trim()
    .min(2, "ISP / Company name must be at least 2 characters.")
    .max(120, "ISP / Company name must be at most 120 characters."),
  phone: z
    .string()
    .trim()
    .max(40, "Phone number must be at most 40 characters.")
    .optional()
    .or(z.literal("")),
  address: z
    .string()
    .trim()
    .max(300, "Address must be at most 300 characters.")
    .optional()
    .or(z.literal("")),
  currencySymbol: z
    .string()
    .trim()
    .min(1, "Currency symbol is required.")
    .max(10, "Currency symbol must be at most 10 characters."),
  receiptFooter: z
    .string()
    .trim()
    .max(500, "Receipt footer must be at most 500 characters.")
    .optional()
    .or(z.literal("")),
});

export type CompanySettingInput = z.infer<typeof companySettingSchema>;
