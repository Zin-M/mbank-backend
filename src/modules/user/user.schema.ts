import { z } from "zod";

// ─── Create User Schema ───────────────────────────────────────────────
/**
 * Validates the request body when creating a new user.
 * - `email` — must be a valid email address
 * - `name`  — at least 2 characters
 * - `phone` — optional free-form string
 */
export const createUserSchema = z.object({
  email: z.email({ error: "A valid email address is required" }),
  name: z.string().min(2, { error: "Name must be at least 2 characters" }),
  phone: z.string().optional(),
});

// ─── Update User Schema ──────────────────────────────────────────────
/**
 * All fields are optional so callers can send partial updates.
 */
export const updateUserSchema = createUserSchema.partial();

// ─── Inferred Types ──────────────────────────────────────────────────
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
