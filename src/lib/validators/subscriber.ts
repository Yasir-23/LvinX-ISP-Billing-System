import { z } from "zod";

export const subscriberStatusEnum = z.enum([
  "ACTIVE",
  "SUSPENDED",
  "DISCONNECTED",
]);

export const subscriberSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be at most 120 characters."),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters.")
    .max(20, "Phone number must be at most 20 characters."),
  cnicOrNationalId: z
    .string()
    .trim()
    .max(30, "CNIC / National ID must be at most 30 characters.")
    .optional()
    .or(z.literal("")),
  address: z
    .string()
    .trim()
    .max(300, "Address must be at most 300 characters.")
    .optional()
    .or(z.literal("")),
  areaId: z.string().min(1, "Please select an Area / Zone."),
  packageId: z.string().min(1, "Please select an Internet Package."),
  customPrice: z
    .number({ message: "Custom price must be a valid number." })
    .finite("Custom price must be finite.")
    .positive("Custom price must be greater than 0.")
    .max(9999999.99, "Custom price exceeds maximum allowed value.")
    .nullable()
    .optional(),
  pppoeUsername: z
    .string()
    .trim()
    .max(80, "PPPoE username must be at most 80 characters.")
    .optional()
    .or(z.literal("")),
  macAddress: z
    .string()
    .trim()
    .max(40, "MAC address must be at most 40 characters.")
    .optional()
    .or(z.literal("")),
  onuSerial: z
    .string()
    .trim()
    .max(60, "ONU serial must be at most 60 characters.")
    .optional()
    .or(z.literal("")),
  staticIp: z
    .string()
    .trim()
    .max(45, "Static IP must be at most 45 characters.")
    .optional()
    .or(z.literal("")),
  status: subscriberStatusEnum.default("ACTIVE"),
  notes: z
    .string()
    .trim()
    .max(500, "Notes must be at most 500 characters.")
    .optional()
    .or(z.literal("")),
});

export type SubscriberInput = z.input<typeof subscriberSchema>;

export const updateSubscriberStatusSchema = z.object({
  id: z.string().min(1, "Subscriber ID is required."),
  status: subscriberStatusEnum,
});

export type UpdateSubscriberStatusInput = z.infer<
  typeof updateSubscriberStatusSchema
>;
