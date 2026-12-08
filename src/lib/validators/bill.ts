import { z } from "zod";

const billingMonthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

export const bulkGenerateBillsSchema = z.object({
  billingMonth: z
    .string()
    .trim()
    .regex(billingMonthRegex, "Billing month must be in YYYY-MM format."),
  dueDate: z
    .string()
    .trim()
    .min(1, "Due date is required.")
    .refine((val) => !Number.isNaN(new Date(val).getTime()), {
      message: "Please provide a valid due date.",
    }),
});

export type BulkGenerateBillsInput = z.infer<typeof bulkGenerateBillsSchema>;

export const adHocBillSchema = z
  .object({
    subscriberId: z.string().min(1, "Please select a subscriber."),
    billingMonth: z
      .string()
      .trim()
      .regex(billingMonthRegex, "Billing month must be in YYYY-MM format.")
      .optional()
      .or(z.literal("")),
    description: z
      .string()
      .trim()
      .min(2, "Description must be at least 2 characters.")
      .max(200, "Description must be at most 200 characters."),
    amount: z
      .number({ message: "Amount must be a valid number." })
      .finite("Amount must be finite.")
      .positive("Amount must be greater than 0.")
      .max(9999999.99, "Amount exceeds maximum allowed value."),
    discount: z
      .number({ message: "Discount must be a valid number." })
      .finite("Discount must be finite.")
      .min(0, "Discount cannot be negative.")
      .max(9999999.99, "Discount exceeds maximum allowed value.")
      .optional()
      .default(0),
    dueDate: z
      .string()
      .trim()
      .min(1, "Due date is required.")
      .refine((val) => !Number.isNaN(new Date(val).getTime()), {
        message: "Please provide a valid due date.",
      }),
  })
  .superRefine((data, ctx) => {
    const discount = data.discount ?? 0;
    if (discount >= data.amount) {
      ctx.addIssue({
        code: "custom",
        path: ["discount"],
        message: "Discount must be less than the bill amount.",
      });
    }
  });

export type AdHocBillInput = z.input<typeof adHocBillSchema>;

export const voidBillSchema = z.object({
  billId: z.string().min(1, "Bill ID is required."),
  reason: z
    .string()
    .trim()
    .min(3, "Void reason must be at least 3 characters.")
    .max(300, "Void reason must be at most 300 characters."),
});

export type VoidBillInput = z.infer<typeof voidBillSchema>;
