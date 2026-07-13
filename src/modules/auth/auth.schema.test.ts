import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { registerSchema, loginSchema, resetPasswordSchema } from "./auth.schema.js";

describe("registerSchema", () => {
  const valid = () => ({
    fullName: "Jane Doe",
    email: "Jane@Example.com",
    password: "password1",
    branchId: randomUUID(),
  });

  it("accepts a valid registration and normalizes the email to lowercase", () => {
    const result = registerSchema.safeParse(valid());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("jane@example.com");
    }
  });

  it("rejects a password shorter than 8 characters", () => {
    const result = registerSchema.safeParse({ ...valid(), password: "short" });
    expect(result.success).toBe(false);
  });

  it("rejects a non-UUID branchId", () => {
    const result = registerSchema.safeParse({ ...valid(), branchId: "not-a-uuid" });
    expect(result.success).toBe(false);
  });

  it("rejects a malformed email", () => {
    const result = registerSchema.safeParse({ ...valid(), email: "nope" });
    expect(result.success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("requires a non-empty password", () => {
    expect(loginSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.com", password: "x" }).success).toBe(true);
  });
});

describe("resetPasswordSchema", () => {
  const valid = { email: "a@b.com", otp: "123456", newPassword: "password1" };

  it("accepts a 6-digit OTP with an 8+ char password", () => {
    expect(resetPasswordSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects an OTP that is not exactly 6 characters", () => {
    expect(resetPasswordSchema.safeParse({ ...valid, otp: "123" }).success).toBe(false);
  });

  it("rejects a weak new password", () => {
    expect(resetPasswordSchema.safeParse({ ...valid, newPassword: "weak" }).success).toBe(false);
  });
});
