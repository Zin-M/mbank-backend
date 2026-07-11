import { Router } from "express";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";
import { AccountTierController } from "./account-tier.controller.js";

const router = Router();
const controller = new AccountTierController();

router.use(authenticateManager, authorizeRoles("Admin", "Branch_Manager"));

/**
 * @openapi
 * components:
 *   schemas:
 *     CreateAccountTierInput:
 *       type: object
 *       required:
 *         - name
 *       properties:
 *         name:
 *           type: string
 *           minLength: 2
 *           maxLength: 80
 *           example: "Gold"
 *         maxDailyAmount:
 *           type: number
 *           minimum: 0
 *           description: Daily transaction amount cap for this tier (0 = fall back to the global default).
 *         maxDailyCount:
 *           type: integer
 *           minimum: 0
 *           description: Daily transaction count cap for this tier (0 = fall back to the global default).
 *         requiresStepUpAuth:
 *           type: boolean
 *         qualifyingDepositVolume:
 *           type: number
 *           minimum: 0
 *           description: Cumulative deposit volume a customer must reach to auto-qualify for this tier.
 *         qualifyingAccountDays:
 *           type: integer
 *           minimum: 0
 *           description: Minimum account age (days) to auto-qualify for this tier.
 *         qualifyingTxCount:
 *           type: integer
 *           minimum: 0
 *           description: Minimum completed transaction count to auto-qualify for this tier.
 *     UpdateAccountTierInput:
 *       type: object
 *       properties:
 *         name:
 *           type: string
 *           minLength: 2
 *           maxLength: 80
 *         maxDailyAmount:
 *           type: number
 *           minimum: 0
 *         maxDailyCount:
 *           type: integer
 *           minimum: 0
 *         requiresStepUpAuth:
 *           type: boolean
 *         qualifyingDepositVolume:
 *           type: number
 *           minimum: 0
 *         qualifyingAccountDays:
 *           type: integer
 *           minimum: 0
 *         qualifyingTxCount:
 *           type: integer
 *           minimum: 0
 */

/**
 * @openapi
 * /api/manager/account-tiers:
 *   get:
 *     tags:
 *       - Account Tiers
 *     summary: List account tiers
 *     description: Returns a paginated list of account tiers, ordered by qualifying deposit volume ascending. Available to any authenticated manager.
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
 *         description: Case-insensitive match on tier name.
 *     responses:
 *       200:
 *         description: Paginated list of account tiers
 *       401:
 *         description: Unauthorized
 */
router.get("/", controller.listTiers);

/**
 * @openapi
 * /api/manager/account-tiers/{tierId}:
 *   get:
 *     tags:
 *       - Account Tiers
 *     summary: Get an account tier by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: tierId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Account tier detail
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Account tier not found
 */
router.get("/:tierId", controller.getTier);

/**
 * @openapi
 * /api/manager/account-tiers:
 *   post:
 *     tags:
 *       - Account Tiers
 *     summary: Create an account tier (Admin only)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateAccountTierInput'
 *     responses:
 *       201:
 *         description: Account tier created successfully
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Admin role required
 *       409:
 *         description: An account tier with this name already exists
 */
router.post("/", authorizeRoles("Admin"), controller.createTier);

/**
 * @openapi
 * /api/manager/account-tiers/{tierId}:
 *   patch:
 *     tags:
 *       - Account Tiers
 *     summary: Update an account tier (Admin only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: tierId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateAccountTierInput'
 *     responses:
 *       200:
 *         description: Account tier updated successfully
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Admin role required
 *       404:
 *         description: Account tier not found
 *       409:
 *         description: An account tier with this name already exists
 */
router.patch("/:tierId", authorizeRoles("Admin"), controller.updateTier);

/**
 * @openapi
 * /api/manager/account-tiers/{tierId}:
 *   delete:
 *     tags:
 *       - Account Tiers
 *     summary: Delete an account tier (Admin only)
 *     description: Deletes an account tier. Fails if any customers are still assigned to it.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: tierId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Account tier deleted successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Admin role required
 *       404:
 *         description: Account tier not found
 *       409:
 *         description: Account tier still has customers assigned
 */
router.delete("/:tierId", authorizeRoles("Admin"), controller.deleteTier);

export default router;
