import { z } from "zod";

export const transactionTypeSchema = z.enum([
  "Deposit",
  "Withdrawal",
  "Transfer_In",
  "Transfer_Out",
  "Reversal_Credit",
  "Reversal_Debit",
]);

export const transactionStatusSchema = z.enum([
  "Pending",
  "Completed",
  "Failed",
  "RolledBack",
]);

export const transactionIdParamSchema = z.object({
  transactionId: z.string().uuid({ message: "A valid transaction ID is required" }),
});

export const listTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: transactionTypeSchema.optional(),
  status: transactionStatusSchema.optional(),
  accountNumber: z.string().trim().min(1).optional(),
  customerId: z.string().uuid({ message: "A valid customer ID is required" }).optional(),
});

export type TransactionIdParamInput = z.infer<typeof transactionIdParamSchema>;
export type ListTransactionsQueryInput = z.infer<typeof listTransactionsQuerySchema>;
