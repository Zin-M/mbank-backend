import { z } from "zod";

export const branchIdParamSchema = z.object({
  branchId: z.string().uuid({ message: "A valid branch ID is required" }),
});

export const listBranchesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).optional(),
});

export const createBranchSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { message: "Branch name must be at least 2 characters" })
    .max(120, { message: "Branch name must be at most 120 characters" }),
  address: z
    .string()
    .trim()
    .max(255, { message: "Address must be at most 255 characters" })
    .optional(),
});

export const updateBranchSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, { message: "Branch name must be at least 2 characters" })
      .max(120, { message: "Branch name must be at most 120 characters" })
      .optional(),
    address: z
      .string()
      .trim()
      .max(255, { message: "Address must be at most 255 characters" })
      .nullable()
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export type BranchIdParamInput = z.infer<typeof branchIdParamSchema>;
export type ListBranchesQueryInput = z.infer<typeof listBranchesQuerySchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
