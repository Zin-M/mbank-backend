import { Router } from "express";
import { TransactionsController } from "./transactions.controller.js";
import { authenticate } from "../../middlewares/auth.js";
import { blockDuringMaintenance } from "../../middlewares/maintenance.js";

const router = Router();
const controller = new TransactionsController();

router.use(authenticate);

/**
 * @openapi
 * components:
 *   schemas:
 *     DepositInput:
 *       type: object
 *       required:
 *         - amount
 *       properties:
 *         amount:
 *           type: number
 *           exclusiveMinimum: 0
 *     WithdrawInput:
 *       type: object
 *       required:
 *         - amount
 *       properties:
 *         amount:
 *           type: number
 *           exclusiveMinimum: 0
 *         stepUpOtp:
 *           type: string
 *           minLength: 6
 *           maxLength: 6
 *           description: 6-digit OTP from a prior 428 step-up challenge (tier daily limit exceeded).
 *     TransferInput:
 *       type: object
 *       required:
 *         - toAccountNumber
 *         - amount
 *       properties:
 *         toAccountNumber:
 *           type: string
 *         amount:
 *           type: number
 *           exclusiveMinimum: 0
 *         stepUpOtp:
 *           type: string
 *           minLength: 6
 *           maxLength: 6
 *           description: 6-digit OTP from a prior 428 step-up challenge (tier daily limit exceeded).
 */

/**
 * @openapi
 * /api/transactions/account:
 *   get:
 *     tags:
 *       - Transactions
 *     summary: Get your own account number, balance, and status
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Account detail
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: No account found for this customer
 */
router.get("/account", controller.getMyAccount);

/**
 * @openapi
 * /api/transactions/limits:
 *   get:
 *     tags:
 *       - Transactions
 *     summary: Get your current tier, daily limits, and today's usage
 *     description: |
 *       Read-only settings view for the customer: current account tier, whether it
 *       requires step-up auth, and the effective daily outbound limits (amount and
 *       count) with today's used/remaining. A `null` limit/remaining means that
 *       limit is unlimited. `perTransactionCap` is the global single-transaction cap
 *       (null if unset). Limits apply to withdrawals + outgoing transfers.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "`{ account, tier, dailyLimits: { amount, count }, perTransactionCap }`"
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: No account found for this customer
 */
router.get("/limits", controller.getMySettings);

/**
 * @openapi
 * /api/transactions/deposit:
 *   post:
 *     tags:
 *       - Transactions
 *     summary: Deposit funds into your own account
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/DepositInput'
 *     responses:
 *       201:
 *         description: Deposit successful
 *       200:
 *         description: Deposit already processed (idempotent replay)
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Account not active or frozen
 *       404:
 *         description: No account found for this customer
 */
router.post("/deposit", blockDuringMaintenance, controller.deposit);

/**
 * @openapi
 * /api/transactions/withdraw:
 *   post:
 *     tags:
 *       - Transactions
 *     summary: Withdraw funds from your own account
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/WithdrawInput'
 *     responses:
 *       201:
 *         description: Withdrawal successful
 *       200:
 *         description: Withdrawal already processed (idempotent replay)
 *       400:
 *         description: Validation failed or insufficient funds
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Account not active, frozen, or daily limit exceeded (tier without step-up)
 *       404:
 *         description: No account found for this customer
 *       428:
 *         description: Step-up verification required — daily limit exceeded on a step-up tier; an OTP was emailed. Repeat the request with `stepUpOtp`.
 */
router.post("/withdraw", blockDuringMaintenance, controller.withdraw);

/**
 * @openapi
 * /api/transactions/transfer:
 *   post:
 *     tags:
 *       - Transactions
 *     summary: Transfer funds to another account
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/TransferInput'
 *     responses:
 *       201:
 *         description: Transfer successful
 *       200:
 *         description: Transfer already processed (idempotent replay)
 *       400:
 *         description: Validation failed, insufficient funds, or recipient cannot receive funds
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Account not active, frozen, or daily limit exceeded (tier without step-up)
 *       404:
 *         description: Recipient account not found
 *       428:
 *         description: Step-up verification required — daily limit exceeded on a step-up tier; an OTP was emailed. Repeat the request with `stepUpOtp`.
 */
router.post("/transfer", blockDuringMaintenance, controller.transfer);

/**
 * @openapi
 * /api/transactions:
 *   get:
 *     tags:
 *       - Transactions
 *     summary: List your transaction history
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
 *         name: type
 *         schema:
 *           type: string
 *           enum: [Deposit, Withdrawal, Transfer_In, Transfer_Out]
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Pending, Completed, Failed, RolledBack]
 *     responses:
 *       200:
 *         description: Transaction list
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: No account found for this customer
 */
router.get("/", controller.listTransactions);

/**
 * @openapi
 * /api/transactions/{transactionId}:
 *   get:
 *     tags:
 *       - Transactions
 *     summary: Get a single transaction
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: transactionId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Transaction detail
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Transaction not found
 */
router.get("/:transactionId", controller.getTransaction);

export default router;
