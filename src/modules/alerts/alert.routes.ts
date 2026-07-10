import { Router } from "express";
import { AlertController } from "./alert.controller.js";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";

const router = Router();
const controller = new AlertController();

router.use(authenticateManager, authorizeRoles("Admin", "Branch_Manager"));

/**
 * @openapi
 * /api/manager/alerts:
 *   get:
 *     tags:
 *       - Security Alerts
 *     summary: List security alerts (branch-scoped)
 *     description: >
 *       Automated alerts raised for high-value / suspicious transactions. Admins see
 *       all branches; Branch Managers see only their own branch. Filter by resolution
 *       status to work the open queue.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *       - in: query
 *         name: resolutionStatus
 *         schema: { type: string, enum: [Open, Resolved, Dismissed] }
 *       - in: query
 *         name: alertType
 *         schema: { type: string, enum: [High_Value_Transaction, Suspicious_Activity] }
 *       - in: query
 *         name: customerId
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Alert list
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/", controller.listAlerts);

/**
 * @openapi
 * /api/manager/alerts/{alertId}:
 *   get:
 *     tags:
 *       - Security Alerts
 *     summary: Get a single security alert
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: alertId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Alert detail
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Alert not found
 */
router.get("/:alertId", controller.getAlert);

/**
 * @openapi
 * /api/manager/alerts/{alertId}/resolve:
 *   patch:
 *     tags:
 *       - Security Alerts
 *     summary: Resolve or dismiss a security alert
 *     description: Marks an Open alert as Resolved (actioned) or Dismissed (false positive), stamping the acting manager and time.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: alertId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [Resolved, Dismissed]
 *               note:
 *                 type: string
 *                 maxLength: 500
 *     responses:
 *       200:
 *         description: Alert resolved
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Alert not found
 *       409:
 *         description: Alert already resolved
 */
router.patch("/:alertId/resolve", controller.resolveAlert);

export default router;
