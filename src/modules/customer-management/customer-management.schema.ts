import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email({ message: "A valid email address is required" });

// Writable KYC lifecycle states. 'Frozen' is intentionally excluded — freezing is
// only done through the dedicated freeze/unfreeze endpoints (audited + broadcast).
export const customerStatusSchema = z.enum([
  "Unverified",
  "Pending_Approval",
  "Active",
  "Rejected",
]);

// Read/filter states — includes 'Frozen' so managers can list frozen customers.
export const customerStatusFilterSchema = z.enum([
  "Unverified",
  "Pending_Approval",
  "Active",
  "Rejected",
  "Frozen",
]);

export const customerIdParamSchema = z.object({
  customerId: z.string().uuid({ message: "A valid customer ID is required" }),
});

const dateStringSchema = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: "Must be a valid date (e.g. 2026-07-01 or an ISO-8601 timestamp)",
});

export const listCustomersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: customerStatusFilterSchema.optional(),
  branchId: z.string().uuid({ message: "A valid branch ID is required" }).optional(),
  tierId: z.string().uuid({ message: "A valid tier ID is required" }).optional(),
  fullName: z.string().trim().min(1).optional(),
  email: z.string().trim().min(1).optional(),
  accountNumber: z.string().trim().min(1).optional(),
  registeredFrom: dateStringSchema.optional(),
  registeredTo: dateStringSchema.optional(),
  search: z.string().trim().min(1).optional(),
});

export const updateCustomerSchema = z
  .object({
    branchId: z.string().uuid({ message: "A valid branch ID is required" }).optional(),
    tierId: z.string().uuid({ message: "A valid tier ID is required" }).optional(),
    fullName: z
      .string()
      .min(2, { message: "Full name must be at least 2 characters" })
      .optional(),
    email: emailSchema.optional(),
    password: z
      .string()
      .min(8, { message: "Password must be at least 8 characters" })
      .optional(),
    status: customerStatusSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const updateCustomerStatusSchema = z.object({
  status: customerStatusSchema,
});

export const accountActionSchema = z.object({
  reason: z.string().trim().min(1).max(500).optional(),
});

export const overrideTierSchema = z.object({
  tierId: z.string().uuid({ message: "A valid tier ID is required" }),
  reason: z.string().trim().min(1).max(500).optional(),
});

export type CustomerIdParamInput = z.infer<typeof customerIdParamSchema>;
export type ListCustomersQueryInput = z.infer<typeof listCustomersQuerySchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type UpdateCustomerStatusInput = z.infer<typeof updateCustomerStatusSchema>;
export type AccountActionInput = z.infer<typeof accountActionSchema>;
export type OverrideTierInput = z.infer<typeof overrideTierSchema>;
