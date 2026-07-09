import { Router } from "express";
import { ManagerTransactionsController } from "./manager-transactions.controller.js";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";

const router = Router();
const controller = new ManagerTransactionsController();

router.use(authenticateManager, authorizeRoles("Admin", "Branch_Manager"));

/**
 * @openapi
 * /api/manager/transactions:
 *   get:
 *     tags:
 *       - Manager Transactions
 *     summary: List transactions across customer accounts
 *     description: Admin managers see all transactions. Branch managers see only transactions for customers in their own branch.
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
 *           enum: [Deposit, Withdrawal, Transfer_In, Transfer_Out, Reversal_Credit, Reversal_Debit]
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Pending, Completed, Failed, RolledBack]
 *       - in: query
 *         name: accountNumber
 *         schema:
 *           type: string
 *       - in: query
 *         name: customerId
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Transaction list
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/", controller.listTransactions);

/**
 * @openapi
 * /api/manager/transactions/{transactionId}:
 *   get:
 *     tags:
 *       - Manager Transactions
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
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Transaction not found
 */
router.get("/:transactionId", controller.getTransaction);

/**
 * @openapi
 * /api/manager/transactions/{transactionId}/rollback:
 *   post:
 *     tags:
 *       - Manager Transactions
 *     summary: Roll back a completed transaction
 *     description: >
 *       Reverses a completed transaction and its balance effects atomically.
 *       Deposits are debited back, withdrawals are re-credited, and transfers
 *       reverse both legs (crediting the sender, debiting the recipient).
 *       Fails if the funds have already been spent and cannot be clawed back.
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
 *         description: Transaction rolled back successfully
 *       400:
 *         description: Transaction type cannot be rolled back
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Transaction not found
 *       409:
 *         description: Already rolled back or insufficient balance to reverse
 */
router.post("/:transactionId/rollback", controller.rollbackTransaction);

export default router;
