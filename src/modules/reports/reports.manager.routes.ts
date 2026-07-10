import { Router } from "express";
import { ReportsController } from "./reports.controller.js";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";

const router = Router();
const controller = new ReportsController();

router.use(authenticateManager, authorizeRoles("Admin", "Branch_Manager"));

/**
 * @openapi
 * /api/manager/reports/audit-logs:
 *   get:
 *     tags:
 *       - Reports
 *     summary: Export the immutable audit & compliance log
 *     description: |
 *       Exports audit-trail records (tier overrides, transaction rollbacks, KYC
 *       approvals/rejections, freezes) with the responsible Manager ID for external
 *       financial audits. Admins export all branches; Branch Managers are scoped to
 *       their own branch. JSON by default, or a CSV download with `format=csv`.
 *       Capped at 10,000 most-recent matching rows.
 *     security:
 *       - bearerAuth: []
 *     parameters:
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
 *       - in: query
 *         name: actionType
 *         schema:
 *           type: string
 *           example: TRANSACTION_ROLLED_BACK
 *       - in: query
 *         name: actorType
 *         schema:
 *           type: string
 *           enum: [Manager, Customer, System]
 *       - in: query
 *         name: format
 *         schema:
 *           type: string
 *           enum: [json, csv]
 *           default: json
 *     responses:
 *       200:
 *         description: Audit records (JSON) or CSV attachment
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/audit-logs", controller.exportAuditLogs);

/**
 * @openapi
 * /api/manager/reports/kyc-pending:
 *   get:
 *     tags:
 *       - Reports
 *     summary: KYC/AML pending-approval queue report
 *     description: |
 *       Lists customers currently awaiting KYC approval (status Pending_Approval)
 *       with a per-branch pending count, to support onboarding and staffing. Admins
 *       may filter by `branchId`; Branch Managers see only their own branch.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: branchId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Admin-only branch filter
 *       - in: query
 *         name: format
 *         schema:
 *           type: string
 *           enum: [json, csv]
 *           default: json
 *     responses:
 *       200:
 *         description: Pending queue (JSON) or CSV attachment
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/kyc-pending", controller.getKycPendingQueue);

/**
 * @openapi
 * /api/manager/reports/alerts:
 *   get:
 *     tags:
 *       - Reports
 *     summary: Security alert & suspicious-activity summary
 *     description: |
 *       Summarizes triggered security alerts over a period — blocked high-value
 *       transactions, suspicious activity, and frozen-account actions — with
 *       breakdowns by severity and resolution status. Admins see all branches;
 *       Branch Managers are scoped to their own branch.
 *     security:
 *       - bearerAuth: []
 *     parameters:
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
 *       - in: query
 *         name: format
 *         schema:
 *           type: string
 *           enum: [json, csv]
 *           default: json
 *     responses:
 *       200:
 *         description: Alert summary (JSON) or CSV attachment
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/alerts", controller.getAlertSummary);

/**
 * @openapi
 * /api/manager/reports/tier-upgrades:
 *   get:
 *     tags:
 *       - Reports
 *     summary: Automated tier-upgrade summary
 *     description: |
 *       Reports customers automatically promoted by the nightly tier-evaluation
 *       batch (SYSTEM-actor tier changes), including from/to tier and the qualifying
 *       deposit volume, transaction count, and account age. Admins see all branches;
 *       Branch Managers are scoped to their own branch.
 *     security:
 *       - bearerAuth: []
 *     parameters:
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
 *       - in: query
 *         name: format
 *         schema:
 *           type: string
 *           enum: [json, csv]
 *           default: json
 *     responses:
 *       200:
 *         description: Tier-upgrade summary (JSON) or CSV attachment
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/tier-upgrades", controller.getTierUpgradeSummary);

export default router;
