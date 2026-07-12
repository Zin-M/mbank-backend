import { Router } from "express";
import { BeneficiaryController } from "./beneficiary.controller.js";
import { authenticate } from "../../middlewares/auth.js";

const router = Router();
const controller = new BeneficiaryController();

router.use(authenticate);

/**
 * @openapi
 * components:
 *   schemas:
 *     Beneficiary:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           format: uuid
 *         nickname:
 *           type: string
 *         accountNumber:
 *           type: string
 *         holderName:
 *           type: string
 *         canReceive:
 *           type: boolean
 *           description: Whether the target account can currently receive transfers.
 *         createdAt:
 *           type: string
 *           format: date-time
 */

/**
 * @openapi
 * /api/beneficiaries:
 *   get:
 *     tags:
 *       - Beneficiaries
 *     summary: List your saved beneficiaries
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "`{ data: Beneficiary[] }` newest first"
 *       401:
 *         description: Unauthorized
 */
router.get("/", controller.list);

/**
 * @openapi
 * /api/beneficiaries:
 *   post:
 *     tags:
 *       - Beneficiaries
 *     summary: Save an account as a beneficiary
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - accountNumber
 *               - nickname
 *             properties:
 *               accountNumber:
 *                 type: string
 *               nickname:
 *                 type: string
 *                 maxLength: 80
 *     responses:
 *       201:
 *         description: Beneficiary saved
 *       400:
 *         description: Validation failed or attempting to add your own account
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Account not found
 *       409:
 *         description: Account already saved as a beneficiary
 */
router.post("/", controller.create);

/**
 * @openapi
 * /api/beneficiaries/{beneficiaryId}:
 *   patch:
 *     tags:
 *       - Beneficiaries
 *     summary: Rename a beneficiary
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: beneficiaryId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - nickname
 *             properties:
 *               nickname:
 *                 type: string
 *                 maxLength: 80
 *     responses:
 *       200:
 *         description: Beneficiary updated
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Beneficiary not found
 */
router.patch("/:beneficiaryId", controller.updateNickname);

/**
 * @openapi
 * /api/beneficiaries/{beneficiaryId}:
 *   delete:
 *     tags:
 *       - Beneficiaries
 *     summary: Remove a beneficiary
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: beneficiaryId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Beneficiary removed
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Beneficiary not found
 */
router.delete("/:beneficiaryId", controller.remove);

export default router;
