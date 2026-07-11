import { Router } from "express";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";
import { BranchController } from "./branch.controller.js";

const router = Router();
const controller = new BranchController();

/**
 * @openapi
 * components:
 *   schemas:
 *     CreateBranchInput:
 *       type: object
 *       required:
 *         - name
 *       properties:
 *         name:
 *           type: string
 *           minLength: 2
 *           maxLength: 120
 *           example: "Yangon Central"
 *         address:
 *           type: string
 *           maxLength: 255
 *           nullable: true
 *           example: "No. 12, Merchant Road, Yangon"
 *     UpdateBranchInput:
 *       type: object
 *       properties:
 *         name:
 *           type: string
 *           minLength: 2
 *           maxLength: 120
 *         address:
 *           type: string
 *           maxLength: 255
 *           nullable: true
 */

/**
 * @openapi
 * /api/manager/branches:
 *   get:
 *     tags:
 *       - Branches
 *     summary: List branches (Admin only)
 *     description: Returns a paginated list of branches. Restricted to Admin-role managers.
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
 *         name: search
 *         schema:
 *           type: string
 *         description: Case-insensitive match on branch name or address.
 *     responses:
 *       200:
 *         description: Paginated list of branches
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get(
  "/",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.listBranches,
);

/**
 * @openapi
 * /api/manager/branches/{branchId}:
 *   get:
 *     tags:
 *       - Branches
 *     summary: Get a branch by ID (Admin only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: branchId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Branch detail
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Branch not found
 */
router.get(
  "/:branchId",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.getBranch,
);

/**
 * @openapi
 * /api/manager/branches:
 *   post:
 *     tags:
 *       - Branches
 *     summary: Create a branch (Admin only)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateBranchInput'
 *     responses:
 *       201:
 *         description: Branch created successfully
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Admin role required
 *       409:
 *         description: A branch with this name already exists
 */
router.post(
  "/",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.createBranch,
);

/**
 * @openapi
 * /api/manager/branches/{branchId}:
 *   patch:
 *     tags:
 *       - Branches
 *     summary: Update a branch (Admin only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: branchId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateBranchInput'
 *     responses:
 *       200:
 *         description: Branch updated successfully
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Admin role required
 *       404:
 *         description: Branch not found
 *       409:
 *         description: A branch with this name already exists
 */
router.patch(
  "/:branchId",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.updateBranch,
);

/**
 * @openapi
 * /api/manager/branches/{branchId}:
 *   delete:
 *     tags:
 *       - Branches
 *     summary: Delete a branch (Admin only)
 *     description: Deletes a branch. Fails if any customers or managers are still assigned to it.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: branchId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Branch deleted successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Admin role required
 *       404:
 *         description: Branch not found
 *       409:
 *         description: Branch still has customers or managers assigned
 */
router.delete(
  "/:branchId",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.deleteBranch,
);

export default router;
