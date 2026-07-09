import type { Request, Response, NextFunction, RequestHandler } from "express";
import { verifyAccessToken } from "../utils/jwt.js";
import { verifyManagerAccessToken } from "../utils/jwt.js";
import { errorResponse } from "../utils/api-response.js";

declare global {
  namespace Express {
    interface Request {
      customer?: { customerId: string; email: string };
      manager?: { managerId: string; email: string; role: string };
    }
  }
}

// ─── Customer Auth ───────────────────────────────────

export const authenticate: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json(errorResponse("Unauthorized: Missing or invalid token"));
    return;
  }

  const token = authHeader.split(" ")[1];

  try {
    const payload = verifyAccessToken(token);
    req.customer = payload;
    next();
  } catch (error) {
    res.status(401).json(errorResponse("Unauthorized: Invalid or expired token"));
  }
};

// ─── Manager Auth ────────────────────────────────────

export const authenticateManager: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json(errorResponse("Unauthorized: Missing or invalid token"));
    return;
  }

  const token = authHeader.split(" ")[1];

  try {
    const payload = verifyManagerAccessToken(token);
    req.manager = payload;
    next();
  } catch (error) {
    res.status(401).json(errorResponse("Unauthorized: Invalid or expired token"));
  }
};

// ─── Role Guard ──────────────────────────────────────

export const authorizeRoles = (...roles: string[]): RequestHandler => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.manager) {
      res.status(401).json(errorResponse("Unauthorized: Not authenticated"));
      return;
    }

    if (!roles.includes(req.manager.role)) {
      res.status(403).json(errorResponse("Forbidden: Insufficient permissions"));
      return;
    }

    next();
  };
};
