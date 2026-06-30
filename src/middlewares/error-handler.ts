import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { errorResponse } from "../utils/api-response.js";

/**
 * Global error-handling middleware.
 *
 * - Zod validation errors → 400 with per-field details.
 * - Everything else        → 500 with a generic message
 *   (stack trace logged server-side only).
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // --- Zod validation errors ---
  if (err instanceof ZodError) {
    const fieldErrors = err.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));

    res.status(400).json(
      errorResponse("Validation failed", JSON.stringify(fieldErrors)),
    );
    return;
  }

  // --- Generic / unexpected errors ---
  console.error("❌ Unhandled error:", err);

  const message =
    err instanceof Error ? err.message : "An unexpected error occurred";

  res.status(500).json(errorResponse(message));
};
