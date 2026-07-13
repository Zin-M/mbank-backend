import type { Request, Response, NextFunction, RequestHandler } from "express";
import { getSystemFlags } from "../modules/system-settings/system-settings.cache.js";
import { errorResponse } from "../utils/api-response.js";

// Blocks customer-facing operations during admin-managed maintenance mode (managers use
// separate routes, so they can still turn it off). Fails open: a settings-read error lets
// the request proceed rather than hard-blocking on a transient DB hiccup.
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
