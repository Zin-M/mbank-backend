import { Router } from "express";
import { ReportsController } from "./reports.controller.js";
import { authenticate } from "../../middlewares/auth.js";

const router = Router();
const controller = new ReportsController();

router.use(authenticate);

/**
 * @openapi
 * /api/reports/statement:
 *   get:
 *     tags:
 *       - Reports
 *     summary: Download your account e-statement (monthly statement)
 *     description: |
 *       Generates an account statement for the authenticated customer over a date
 *       range, including opening/closing balances, per-transaction running balance,
 *       and deposit/withdrawal/transfer totals. Returns JSON by default or a CSV
 *       download when `format=csv`. Defaults to the last 30 days when no range is given.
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
 *         description: Statement (JSON) or CSV attachment
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: No account found for this customer
 */
router.get("/statement", controller.getStatement);

export default router;
