import { describe, it, expect } from "vitest";
import {
  depositSchema,
  withdrawSchema,
  transferSchema,
  idempotencyKeySchema,
  listTransactionsQuerySchema,
} from "./transactions.schema.js";

describe("transaction amount rules", () => {
  it("UT-T1 rejects an amount of 0", () => {
    expect(depositSchema.safeParse({ amount: 0 }).success).toBe(false);
  });

  it("UT-T2 rejects a negative amount", () => {
    expect(depositSchema.safeParse({ amount: -100 }).success).toBe(false);
  });

  it("UT-T3 rejects an amount with more than 2 decimal places", () => {
    expect(depositSchema.safeParse({ amount: 100.555 }).success).toBe(false);
    expect(depositSchema.safeParse({ amount: 0.001 }).success).toBe(false);
  });

  it("UT-T4 accepts a numeric string and converts it to a number", () => {
    const result = depositSchema.safeParse({ amount: "250.50" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.amount).toBe(250.5);
    }
  });

  it("UT-T9 accepts every valid 2-decimal amount (floating-point regression)", () => {
    for (const amount of [0.29, 1.15, 4.35, 19.99]) {
      expect(depositSchema.safeParse({ amount }).success, `amount ${amount}`).toBe(true);
    }
    let rejected = 0;
    for (let cents = 1; cents <= 100000; cents++) {
      if (!depositSchema.safeParse({ amount: cents / 100 }).success) rejected++;
    }
    expect(rejected).toBe(0);
  });
});

describe("step-up OTP", () => {
  it("UT-T5 rejects a 5-digit stepUpOtp but allows it to be missing", () => {
    expect(withdrawSchema.safeParse({ amount: 100, stepUpOtp: "12345" }).success).toBe(false);
    expect(withdrawSchema.safeParse({ amount: 100 }).success).toBe(true);
  });
});

describe("Idempotency-Key header", () => {
  it("UT-T6 rejects an empty or whitespace-only key", () => {
    expect(idempotencyKeySchema.safeParse("").success).toBe(false);
    expect(idempotencyKeySchema.safeParse("   ").success).toBe(false);
    expect(idempotencyKeySchema.safeParse("6f1c2a9e-key").success).toBe(true);
  });
});

describe("transfer input", () => {
  it("UT-T7 rejects a transfer with an empty recipient account number", () => {
    expect(transferSchema.safeParse({ toAccountNumber: "", amount: 100 }).success).toBe(false);
    expect(transferSchema.safeParse({ toAccountNumber: "   ", amount: 100 }).success).toBe(false);
  });
});

describe("transaction list query", () => {
  it("UT-T8 rejects limit=101 and defaults to page 1, limit 20", () => {
    expect(listTransactionsQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
    const result = listTransactionsQuerySchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(1);
      expect(result.data.limit).toBe(20);
    }
  });
});
