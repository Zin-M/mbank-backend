import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email({ message: "A valid email address is required" });

// ─── Login ───────────────────────────────────────────

export const managerLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { message: "Password is required" }),
});

// ─── Create Manager (Admin only) ─────────────────────

export const createManagerSchema = z.object({
  branchId: z.string().uuid({ message: "A valid branch ID is required" }),
  role: z.enum(["Admin", "Branch_Manager"], {
    message: "Role must be Admin or Branch_Manager",
  }),
  fullName: z.string().min(2, { message: "Full name must be at least 2 characters" }),
  email: emailSchema,
  password: z.string().min(8, { message: "Password must be at least 8 characters" }),
});

// ─── List Managers (Admin only) ──────────────────────

export const listManagersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  role: z
    .enum(["Admin", "Branch_Manager"], {
      message: "Role must be Admin or Branch_Manager",
    })
    .optional(),
  branchId: z.string().uuid({ message: "A valid branch ID is required" }).optional(),
  status: z
    .enum(["Active", "Inactive"], {
      message: "Status must be Active or Inactive",
    })
    .optional(),
  fullName: z.string().trim().min(1).optional(),
  email: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).optional(),
});

// ─── Update Manager (Admin only) ─────────────────────

export const updateManagerSchema = z
  .object({
    branchId: z.string().uuid({ message: "A valid branch ID is required" }).optional(),
    role: z
      .enum(["Admin", "Branch_Manager"], {
        message: "Role must be Admin or Branch_Manager",
      })
      .optional(),
    fullName: z
      .string()
      .min(2, { message: "Full name must be at least 2 characters" })
      .optional(),
    email: emailSchema.optional(),
    password: z
      .string()
      .min(8, { message: "Password must be at least 8 characters" })
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

// ─── Update Profile (name / password only) ───────────

export const updateManagerProfileSchema = z.object({
  fullName: z
    .string()
    .min(2, { message: "Full name must be at least 2 characters" })
    .optional(),
  currentPassword: z.string().min(1, { message: "Current password is required" }),
  newPassword: z
    .string()
    .min(8, { message: "New password must be at least 8 characters" })
    .optional(),
});

// ─── Refresh Token ───────────────────────────────────

export const managerRefreshTokenSchema = z.object({
  refreshToken: z.string().min(1, { message: "Refresh token is required" }),
});

// ─── Inferred Types ──────────────────────────────────

export type ManagerLoginInput = z.infer<typeof managerLoginSchema>;
export type CreateManagerInput = z.infer<typeof createManagerSchema>;
export type ListManagersQueryInput = z.infer<typeof listManagersQuerySchema>;
export type UpdateManagerInput = z.infer<typeof updateManagerSchema>;
export type UpdateManagerProfileInput = z.infer<typeof updateManagerProfileSchema>;
export type ManagerRefreshTokenInput = z.infer<typeof managerRefreshTokenSchema>;
