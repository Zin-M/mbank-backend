import { z } from "zod";

export const createBeneficiarySchema = z.object({
  accountNumber: z
    .string()
    .trim()
    .min(1, { message: "Account number is required" }),
  nickname: z
    .string()
    .trim()
    .min(1, { message: "Nickname is required" })
    .max(80, { message: "Nickname must be at most 80 characters" }),
});

export const updateBeneficiarySchema = z.object({
  nickname: z
    .string()
    .trim()
    .min(1, { message: "Nickname is required" })
    .max(80, { message: "Nickname must be at most 80 characters" }),
});

export const beneficiaryIdParamSchema = z.object({
  beneficiaryId: z.string().uuid({ message: "A valid beneficiary ID is required" }),
});

export type CreateBeneficiaryInput = z.infer<typeof createBeneficiarySchema>;
export type UpdateBeneficiaryInput = z.infer<typeof updateBeneficiarySchema>;
