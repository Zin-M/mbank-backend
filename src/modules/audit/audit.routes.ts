import { Router } from "express";
import { AuditController } from "./audit.controller.js";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";

const router = Router();
const controller = new AuditController();

router.use(authenticateManager, authorizeRoles("Admin", "Branch_Manager"));

/**
 * @openapi
 * /api/manager/audit-logs:
 *   get:
 *     tags:
 *       - Audit Logs
 *     summary: List immutable audit-log records
 *     description: |
 *       Append-only audit trail of privileged actions (customer approvals/rejections,
 *       status and tier changes, deletions, transaction rollbacks). Admin managers see
 *       all branches; Branch Managers see only records scoped to their own branch.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *       - in: query
 *         name: actionType
 *         schema:
 *           type: string
 *           example: CUSTOMER_TIER_CHANGED
 *       - in: query
 *         name: actorType
 *         schema:
 *           type: string
 *           enum: [Manager, Customer, System]
 *       - in: query
 *         name: targetType
 *         schema:
 *           type: string
 *           example: Customer
 *       - in: query
 *         name: targetId
 *         schema:
 *           type: string
 *       - in: query
 *         name: customerId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: managerId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: from
 *         schema:
 *           type: string
 *           format: date-time
 *       - in: query
 *         name: to
 *         schema:
 *           type: string
 *           format: date-time
 *     responses:
 *       200:
 *         description: Audit-log list
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/", controller.listAuditLogs);

export default router;
