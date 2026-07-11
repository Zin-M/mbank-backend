import { Router } from "express";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";
import { SystemSettingsController } from "./system-settings.controller.js";

const router = Router();
const controller = new SystemSettingsController();

/**
 * @openapi
 * components:
 *   schemas:
 *     UpdateSystemSettingsInput:
 *       type: object
 *       properties:
 *         maintenanceMode:
 *           type: boolean
 *         defaultDailyCountLimit:
 *           type: integer
 *           minimum: 1
 *         defaultDailyAmountLimit:
 *           type: number
 *           minimum: 0
 *         maxAmountPerTransaction:
 *           type: number
 *           minimum: 0
 *         highValueAlertThreshold:
 *           type: number
 *           minimum: 0
 *           description: Transactions at or above this amount raise a High_Value_Transaction security alert.
 *         workingHoursStart:
 *           type: string
 *           example: "09:00"
 *         workingHoursEnd:
 *           type: string
 *           example: "17:00"
 *         noticeAnnouncement:
 *           type: string
 *           nullable: true
 */

/**
 * @openapi
 * /api/manager/system-settings:
 *   get:
 *     tags:
 *       - System Settings
 *     summary: Get system settings
 *     description: Returns the singleton system settings row.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: System settings
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get(
  "/",
  authenticateManager,
  authorizeRoles("Admin", "Branch_Manager"),
  controller.getSettings,
);

/**
 * @openapi
 * /api/manager/system-settings:
 *   patch:
 *     tags:
 *       - System Settings
 *     summary: Update system settings (Admin only)
 *     description: Updates the singleton system settings row. Only Admin-role managers can update these settings.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateSystemSettingsInput'
 *     responses:
 *       200:
 *         description: System settings updated successfully
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Admin role required
 */
router.patch(
  "/",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.updateSettings,
);

export default router;
