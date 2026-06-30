import { z } from "zod";

export const registerSchema = z.object({
  fullName: z.string().min(2, { message: "Full name must be at least 2 characters" }),
  email: z.string().email({ message: "A valid email address is required" }),
  password: z.string().min(8, { message: "Password must be at least 8 characters" }),
});

export const loginSchema = z.object({
  email: z.string().email({ message: "A valid email address is required" }),
  password: z.string().min(1, { message: "Password is required" }),
});

export const verifyOtpSchema = z.object({
  email: z.string().email({ message: "A valid email address is required" }),
  otp: z.string().length(6, { message: "OTP must be 6 digits" }),
});

export const resendOtpSchema = z.object({
  email: z.string().email({ message: "A valid email address is required" }),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, { message: "Refresh token is required" }),
});

// Inferred types
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type ResendOtpInput = z.infer<typeof resendOtpSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
