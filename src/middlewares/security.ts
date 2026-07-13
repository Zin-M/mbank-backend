import helmet from "helmet";
import rateLimit from "express-rate-limit";
import type { Request, Response } from "express";
import { errorResponse } from "../utils/api-response.js";

export const securityHeaders = helmet();

const FIFTEEN_MINUTES = 15 * 60 * 1000;

// Each limiter gets its own independent counter, so different concerns don't
// share a budget. Rejections return the standard API error envelope with 429.
export function makeRateLimiter(limit: number, message: string) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit,
    standardHeaders: "draft-7", // RateLimit-Limit / -Remaining / -Reset headers
    legacyHeaders: false,
    handler: (_req: Request, res: Response) => {
      res.status(429).json(errorResponse(message));
    },
  });
}

/** Login endpoints (customer + manager): throttles password brute-force. */
export const loginLimiter = makeRateLimiter(
  10,
  "Too many login attempts. Please try again in a few minutes.",
);

/** OTP / email-triggering endpoints: throttles code brute-force and email spam. */
export const otpLimiter = makeRateLimiter(
  10,
  "Too many requests. Please wait a few minutes before trying again.",
);
