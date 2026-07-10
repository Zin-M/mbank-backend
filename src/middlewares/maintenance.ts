import type { Request, Response, NextFunction, RequestHandler } from "express";
import { getSystemFlags } from "../modules/system-settings/system-settings.cache.js";
import { errorResponse } from "../utils/api-response.js";

/**
 * Blocks customer-facing operations while the system is in maintenance mode
 * (a global, admin-managed setting). Managers use separate routes, so they can
 * still log in and turn maintenance off while it is active.
 *
 * Fails open: if the settings read errors, the request proceeds rather than
 * hard-blocking the whole system on a transient DB hiccup.
 */
export const blockDuringMaintenance: RequestHandler = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { maintenanceMode, noticeAnnouncement } = await getSystemFlags();
    if (maintenanceMode) {
      res
        .status(503)
        .json(
          errorResponse(
            noticeAnnouncement ??
              "The service is temporarily unavailable for scheduled maintenance. Please try again later.",
          ),
        );
      return;
    }
  } catch (err) {
    console.error("Maintenance-mode check failed; allowing request:", err);
  }

  next();
};
