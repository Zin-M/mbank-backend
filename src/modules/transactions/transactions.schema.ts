import { z } from "zod";

const amountSchema = z
  .union([z.number(), z.string()])
  .transform((val) => (typeof val === "string" ? Number(val) : val))
  .pipe(
    z
      .number()
      .finite()
      .positive({ message: "Amount must be greater than 0" }),
  )
  // Compare with the value rounded to 2 decimals. `val * 100` is not exact in
  // floating point (19.99 * 100 = 1998.9999999999998), which rejected valid amounts.
  .refine((val) => Number(val.toFixed(2)) === val, {
    message: "Amount must not have more than 2 decimal places",
  });

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(1, { message: "Idempotency-Key header is required" })
  .max(255);

export const depositSchema = z.object({
  amount: amountSchema,
});

// 6-digit code returned after a 428 step-up challenge (tier daily limit exceeded).
const stepUpOtpSchema = z
  .string()
  .trim()
  .length(6, { message: "stepUpOtp must be 6 digits" })
  .optional();

export const withdrawSchema = z.object({
  amount: amountSchema,
  stepUpOtp: stepUpOtpSchema,
});

export const transferSchema = z.object({
  toAccountNumber: z
    .string()
    .trim()
    .min(1, { message: "Recipient account number is required" }),
  amount: amountSchema,
  stepUpOtp: stepUpOtpSchema,
});

export const transactionTypeSchema = z.enum([
  "Deposit",
  "Withdrawal",
  "Transfer_In",
  "Transfer_Out",
]);

export const transactionStatusSchema = z.enum([
  "Pending",
  "Completed",
  "Failed",
  "RolledBack",
]);

export const listTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: transactionTypeSchema.optional(),
  status: transactionStatusSchema.optional(),
});

export const transactionIdParamSchema = z.object({
  transactionId: z.string().uuid({ message: "A valid transaction ID is required" }),
});

export type DepositInput = z.infer<typeof depositSchema>;
export type WithdrawInput = z.infer<typeof withdrawSchema>;
export type TransferInput = z.infer<typeof transferSchema>;
export type ListTransactionsQueryInput = z.infer<typeof listTransactionsQuerySchema>;
export type TransactionIdParamInput = z.infer<typeof transactionIdParamSchema>;
