import { Router } from "express";
import { JobsController } from "./jobs.controller.js";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";

const router = Router();
const controller = new JobsController();

// Background-job control is Admin-only.
router.use(authenticateManager, authorizeRoles("Admin"));

/**
 * @openapi
 * /api/manager/jobs/tier-evaluation/run:
 *   post:
 *     tags:
 *       - Background Jobs
 *     summary: Trigger an immediate tier-evaluation run (Admin only)
 *     description: >
 *       Enqueues an on-demand run of the automated tier-evaluation batch job (the
 *       same job that runs nightly on a cron schedule). Returns immediately with a
 *       job id; poll GET /api/manager/jobs/tier-evaluation/{jobId} or watch the
 *       Bull-Board dashboard at /admin/queues for progress and results.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       202:
 *         description: Tier evaluation enqueued
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden – Admin role required
 */
router.post("/tier-evaluation/run", controller.runTierEvaluation);

/**
 * @openapi
 * /api/manager/jobs/tier-evaluation/{jobId}:
 *   get:
 *     tags:
 *       - Background Jobs
 *     summary: Get a tier-evaluation job's status and result (Admin only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Job status and (when finished) the evaluation summary
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden – Admin role required
 *       404:
 *         description: Job not found
 */
router.get("/tier-evaluation/:jobId", controller.getTierEvaluationJob);

export default router;
