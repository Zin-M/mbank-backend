import type { RequestHandler } from "express";
import { errorResponse } from "../utils/api-response.js";

/**
 * Defense-in-depth request guard. The primary protections live elsewhere — Prisma
 * parameterizes every query (SQL injection) and no endpoint reads files from user
 * input (path traversal) — so this layer just rejects obviously hostile requests
 * cheaply, before they reach any handler.
 *
 *  1. Path traversal / null bytes in the URL — guards any future file-serving code.
 *  2. Prototype-pollution keys (__proto__, constructor, prototype) in body/query.
 */

// Matches a traversal segment (`../` or `..\`), or a null byte, raw or percent-encoded.
const TRAVERSAL_RE = /\.\.[/\\]|%2e%2e|%252e|\0|%00/i;

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_SCAN_DEPTH = 12;

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// JSON.parse places a "__proto__" key as an own enumerable property, so a plain
// key walk (bounded in depth) catches pollution attempts without a deep merge.
function hasDangerousKey(value: unknown, depth = 0): boolean {
  if (depth > MAX_SCAN_DEPTH || value === null || typeof value !== "object") {
    return false;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) return true;
    if (hasDangerousKey(child, depth + 1)) return true;
  }
  return false;
}

export const requestGuard: RequestHandler = (req, res, next) => {
  const url = req.originalUrl;
  if (TRAVERSAL_RE.test(url) || TRAVERSAL_RE.test(safeDecode(url))) {
    res.status(400).json(errorResponse("Malformed request path"));
    return;
  }

  if (hasDangerousKey(req.body) || hasDangerousKey(req.query)) {
    res.status(400).json(errorResponse("Request contains disallowed keys"));
    return;
  }

  next();
};
