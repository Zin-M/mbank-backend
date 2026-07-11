import { Router } from "express";
import { authorizeRoles } from "../../middlewares/auth.js";
import { MonitoringChartsController } from "./monitoring.charts.controller.js";

/**
 * Dashboard chart endpoints. Mounted under /api/manager/dashboard/charts by
 * monitoring.routes.ts, which already applies authenticateManager +
 * authorizeRoles("Admin", "Branch_Manager") to the whole dashboard router.
 */
const router = Router();
const controller = new MonitoringChartsController();

/**
 * @openapi
 * components:
 *   parameters:
 *     ChartDays:
 *       in: query
 *       name: days
 *       schema:
 *         type: integer
 *         minimum: 1
 *         maximum: 365
 *         default: 30
 *       description: Window size in days (ignored when from/to are given).
 *     ChartFrom:
 *       in: query
 *       name: from
 *       schema:
 *         type: string
 *         example: "2026-06-01"
 *       description: Window start (inclusive). Overrides `days`.
 *     ChartTo:
 *       in: query
 *       name: to
 *       schema:
 *         type: string
 *         example: "2026-07-01"
 *       description: Window end (inclusive; a date-only value covers the whole UTC day).
 */

/**
 * @openapi
 * /api/manager/dashboard/charts/transaction-volume:
 *   get:
 *     tags:
 *       - Dashboard Charts
 *     summary: Transaction volume trend (stacked area / line)
 *     description: |
 *       Completed transaction volume per day (or ISO week, keyed by its Monday),
 *       split into deposits, withdrawals, and transfers. Buckets are UTC and
 *       zero-filled — every period in the window is present even with no activity.
 *
 *       `transfers` sums both legs (Transfer_In + Transfer_Out), so branch-scoped
 *       views capture inbound and outbound activity; reversal entries are excluded.
 *       `count` is the number of completed transactions in the bucket.
 *       Branch managers see only their branch; Admins see all branches.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ChartDays'
 *       - $ref: '#/components/parameters/ChartFrom'
 *       - $ref: '#/components/parameters/ChartTo'
 *       - in: query
 *         name: granularity
 *         schema:
 *           type: string
 *           enum: [day, week]
 *           default: day
 *     responses:
 *       200:
 *         description: "`{ granularity, series: [{ date, deposits, withdrawals, transfers, count }] }`"
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/transaction-volume", controller.transactionVolumeTrend);

/**
 * @openapi
 * /api/manager/dashboard/charts/transaction-mix:
 *   get:
 *     tags:
 *       - Dashboard Charts
 *     summary: Transaction count and volume by type (donut)
 *     description: |
 *       Completed transactions in the window grouped by type. Always returns all
 *       four activity types (Deposit, Withdrawal, Transfer_In, Transfer_Out),
 *       zero-filled; reversal entries are excluded.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ChartDays'
 *       - $ref: '#/components/parameters/ChartFrom'
 *       - $ref: '#/components/parameters/ChartTo'
 *     responses:
 *       200:
 *         description: "`{ items: [{ type, count, amount }] }`"
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/transaction-mix", controller.transactionMix);

/**
 * @openapi
 * /api/manager/dashboard/charts/customer-growth:
 *   get:
 *     tags:
 *       - Dashboard Charts
 *     summary: Customer registrations per day with cumulative total (column + line)
 *     description: |
 *       New registrations per UTC day (zero-filled) plus a running cumulative
 *       total that includes customers registered before the window.
 *
 *       `approved` is cohort-based — customers registered that day whose status
 *       is Active/Frozen today (there is no stored approval timestamp), not
 *       approvals performed that day.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ChartDays'
 *       - $ref: '#/components/parameters/ChartFrom'
 *       - $ref: '#/components/parameters/ChartTo'
 *     responses:
 *       200:
 *         description: "`{ series: [{ date, registered, approved, cumulative }] }`"
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/customer-growth", controller.customerGrowth);

/**
 * @openapi
 * /api/manager/dashboard/charts/alerts-summary:
 *   get:
 *     tags:
 *       - Dashboard Charts
 *     summary: Security alerts by status and severity (grouped bar)
 *     description: |
 *       Alert counts split by resolution status (Open / Resolved / Dismissed) and
 *       severity (high / critical), plus the average time-to-resolution in minutes
 *       (null when nothing has been resolved). Omit `days` for all-time totals.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: days
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 365
 *         description: Optional window (on alert creation date). Omitted = all-time.
 *     responses:
 *       200:
 *         description: "`{ byStatus: [{ status, high, critical }], avgResolutionMinutes }`"
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/alerts-summary", controller.alertsSummary);

/**
 * @openapi
 * /api/manager/dashboard/charts/tier-distribution:
 *   get:
 *     tags:
 *       - Dashboard Charts
 *     summary: Customers per account tier (donut)
 *     description: |
 *       Customer count per tier, ordered entry → premium (by qualifying deposit
 *       volume). Tiers with zero customers are included. Branch managers see
 *       counts for their own branch only.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "`{ items: [{ tierId, tierName, customers }] }`"
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/tier-distribution", controller.tierDistribution);

/**
 * @openapi
 * /api/manager/dashboard/charts/branch-comparison:
 *   get:
 *     tags:
 *       - Dashboard Charts
 *     summary: Per-branch volume, transactions, and customers (horizontal bar, Admin only)
 *     description: |
 *       One row per branch — completed transaction volume and count within the
 *       window, plus total customer count — sorted by volume descending.
 *       Admin only; Branch_Managers receive 403.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ChartDays'
 *       - $ref: '#/components/parameters/ChartFrom'
 *       - $ref: '#/components/parameters/ChartTo'
 *     responses:
 *       200:
 *         description: "`{ items: [{ branchId, branchName, volume, transactions, customers }] }`"
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Admin role required
 */
router.get("/branch-comparison", authorizeRoles("Admin"), controller.branchComparison);

export default router;
