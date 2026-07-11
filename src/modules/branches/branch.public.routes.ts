import { Router } from "express";
import { BranchController } from "./branch.controller.js";

/**
 * Public, unauthenticated branch endpoints. Mounted at /api/branches.
 *
 * Read-only and intentionally exposes only id/name/address so a prospective
 * customer can choose a branch during registration (before they have an account).
 * All branch management (create/update/delete) lives on the Admin-only
 * /api/manager/branches surface.
 */
const router = Router();
const controller = new BranchController();

/**
 * @openapi
 * /api/branches:
 *   get:
 *     tags:
 *       - Branches
 *     summary: List branches (public, for registration)
 *     description: >
 *       Public read-only list of branches for the customer registration branch
 *       picker. Returns only id, name, and address (no internal counts) and
 *       requires no authentication.
 *     responses:
 *       200:
 *         description: List of branches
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
 *                     data:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                             format: uuid
 *                           name:
 *                             type: string
 *                           address:
 *                             type: string
 *                             nullable: true
 */
router.get("/", controller.listPublicBranches);

export default router;
