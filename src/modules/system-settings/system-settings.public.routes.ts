import { Router } from "express";
import type { Request, Response } from "express";
import { getSystemFlags } from "./system-settings.cache.js";
import { successResponse } from "../../utils/api-response.js";

/**
 * Public, unauthenticated system status. Mounted at /api/status.
 *
 * The frontend polls this (e.g. at app boot and on an interval) to decide whether
 * to show the maintenance screen or a notice banner — it must work with no token,
 * since during maintenance customers can't authenticate. Reads the cached flags
 * (short TTL), so frequent polling is cheap.
 */
const router = Router();

const DEFAULT_MAINTENANCE_MESSAGE =
  "The service is temporarily unavailable for scheduled maintenance. Please try again later.";

/**
 * @openapi
 * /api/status:
 *   get:
 *     tags:
 *       - System Status
 *     summary: Public system status (maintenance mode + notice)
 *     description: >
 *       Unauthenticated. Tells the frontend whether the system is in maintenance
 *       mode and returns the current public notice/announcement (if any). Use
 *       `maintenanceMode` to gate the app behind a maintenance screen, and
 *       `notice` to show an informational banner.
 *     responses:
 *       200:
 *         description: Current system status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     maintenanceMode:
 *                       type: boolean
 *                     notice:
 *                       type: string
 *                       nullable: true
 *                       description: Admin-set announcement; during maintenance this is the maintenance message.
 *                     maintenanceMessage:
 *                       type: string
 *                       nullable: true
 *                       description: Message to show on the maintenance screen (notice, or a default). Null when not in maintenance.
 *                     serverTime:
 *                       type: string
 *                       format: date-time
 */
router.get("/", async (_req: Request, res: Response) => {
  // Fail open: if the settings read errors, report "not in maintenance" rather
  // than trapping users behind a maintenance screen on a transient DB hiccup.
  let maintenanceMode = false;
  let notice: string | null = null;
  try {
    const flags = await getSystemFlags();
    maintenanceMode = flags.maintenanceMode;
    notice = flags.noticeAnnouncement;
  } catch (err) {
    console.error("Public status read failed; reporting available:", err);
  }

  res.json(
    successResponse({
      maintenanceMode,
      notice,
      maintenanceMessage: maintenanceMode ? notice ?? DEFAULT_MAINTENANCE_MESSAGE : null,
      serverTime: new Date().toISOString(),
    }),
  );
});

export default router;
