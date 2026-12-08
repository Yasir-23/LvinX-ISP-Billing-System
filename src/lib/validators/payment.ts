import { PaymentMethod } from "@prisma/client";
import { z } from "zod";

export const recordPaymentSchema = z.object({
  billId: z.string().min(1, "Please select a bill."),
  amount: z
    .number({ message: "Amount must be a valid number." })
    .finite("Amount must be finite.")
    .positive("Payment amount must be greater than 0.")
    .max(9999999.99, "Amount exceeds maximum allowed value."),
  method: z.nativeEnum(PaymentMethod, {
    message: "Please select a valid payment method.",
  }),
  referenceNumber: z
    .string()
    .trim()
    .max(100, "Reference number must be at most 100 characters.")
    .optional()
    .or(z.literal("")),
  notes: z
    .string()
    .trim()
    .max(300, "Notes must be at most 300 characters.")
    .optional()
    .or(z.literal("")),
});

export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;

export const voidPaymentSchema = z.object({
  paymentId: z.string().min(1, "Payment ID is required."),
  reason: z
    .string()
    .trim()
    .min(5, "Void reason must be at least 5 characters.")
    .max(300, "Void reason must be at most 300 characters."),
});

export type VoidPaymentInput = z.infer<typeof voidPaymentSchema>;
