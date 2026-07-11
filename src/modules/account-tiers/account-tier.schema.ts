import { z } from "zod";

const decimalInputSchema = z.union([
  z.number().nonnegative(),
  z.string().trim().min(1).regex(/^\d+(\.\d+)?$/, {
    message: "Value must be a non-negative decimal",
  }),
]);

export const tierIdParamSchema = z.object({
  tierId: z.string().uuid({ message: "A valid tier ID is required" }),
});

export const listAccountTiersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).optional(),
});

export const createAccountTierSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { message: "Tier name must be at least 2 characters" })
    .max(80, { message: "Tier name must be at most 80 characters" }),
  maxDailyAmount: decimalInputSchema.optional(),
  maxDailyCount: z.number().int().min(0).optional(),
  requiresStepUpAuth: z.boolean().optional(),
  qualifyingDepositVolume: decimalInputSchema.optional(),
  qualifyingAccountDays: z.number().int().min(0).optional(),
  qualifyingTxCount: z.number().int().min(0).optional(),
});

export const updateAccountTierSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, { message: "Tier name must be at least 2 characters" })
      .max(80, { message: "Tier name must be at most 80 characters" })
      .optional(),
    maxDailyAmount: decimalInputSchema.optional(),
    maxDailyCount: z.number().int().min(0).optional(),
    requiresStepUpAuth: z.boolean().optional(),
    qualifyingDepositVolume: decimalInputSchema.optional(),
    qualifyingAccountDays: z.number().int().min(0).optional(),
    qualifyingTxCount: z.number().int().min(0).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export type TierIdParamInput = z.infer<typeof tierIdParamSchema>;
export type ListAccountTiersQueryInput = z.infer<typeof listAccountTiersQuerySchema>;
export type CreateAccountTierInput = z.infer<typeof createAccountTierSchema>;
export type UpdateAccountTierInput = z.infer<typeof updateAccountTierSchema>;
