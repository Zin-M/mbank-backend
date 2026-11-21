import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { errorResponse } from "../utils/api-response.js";
import { HttpError } from "../utils/http-error.js";

// Zod errors → 400 with per-field details; HttpError → its status; anything else → 500.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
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

  if (err instanceof HttpError) {
    res.status(err.statusCode).json(errorResponse(err.message));
    return;
  }

  // Malformed JSON request body.
  if (
    err instanceof SyntaxError &&
    "statusCode" in err &&
    err.statusCode === 400 &&
    "type" in err &&
    err.type === "entity.parse.failed"
  ) {
    res.status(400).json(errorResponse("Invalid JSON body"));
    return;
  }

  // Log the full error on the server only. Raw messages (e.g. Prisma errors) can
  // contain file paths, query details and source code, so the client gets a generic one.
  console.error("❌ Unhandled error:", err);

  res.status(500).json(errorResponse("An unexpected error occurred"));
};
