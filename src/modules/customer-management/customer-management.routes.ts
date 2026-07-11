import { Router } from "express";
import { CustomerManagementController } from "./customer-management.controller.js";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";

const router = Router();
const controller = new CustomerManagementController();

router.use(authenticateManager, authorizeRoles("Admin", "Branch_Manager"));

/**
 * @openapi
 * components:
 *   schemas:
 *     UpdateCustomerInput:
 *       type: object
 *       properties:
 *         branchId:
 *           type: string
 *           format: uuid
 *         tierId:
 *           type: string
 *           format: uuid
 *         fullName:
 *           type: string
 *           minLength: 2
 *         email:
 *           type: string
 *           format: email
 *         password:
 *           type: string
 *           minLength: 8
 *         status:
 *           type: string
 *           enum: [Unverified, Pending_Approval, Active, Rejected]
 *     UpdateCustomerStatusInput:
 *       type: object
 *       required:
 *         - status
 *       properties:
 *         status:
 *           type: string
 *           enum: [Unverified, Pending_Approval, Active, Rejected]
 *     AccountActionInput:
 *       type: object
 *       properties:
 *         reason:
 *           type: string
 *           minLength: 1
 *           maxLength: 500
 *           description: Optional note recorded in the audit log and broadcast to the dashboard.
 */

/**
 * @openapi
 * /api/manager/customers:
 *   get:
 *     tags:
 *       - Customer Management
 *     summary: List customer accounts
 *     description: Admin managers can view all customers. Branch managers can view only customers in their own branch.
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
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Unverified, Pending_Approval, Active, Rejected, Frozen]
 *       - in: query
 *         name: branchId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: tierId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: fullName
 *         schema:
 *           type: string
 *         description: Case-insensitive partial match on full name.
 *       - in: query
 *         name: email
 *         schema:
 *           type: string
 *         description: Case-insensitive partial match on email.
 *       - in: query
 *         name: accountNumber
 *         schema:
 *           type: string
 *         description: Case-insensitive partial match on the customer's account number.
 *       - in: query
 *         name: registeredFrom
 *         schema:
 *           type: string
 *           example: "2026-01-01"
 *         description: Only customers registered on/after this date (inclusive).
 *       - in: query
 *         name: registeredTo
 *         schema:
 *           type: string
 *           example: "2026-07-01"
 *         description: Only customers registered on/before this date (inclusive; a date-only value covers the whole day).
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: General case-insensitive match across full name and email.
 *     responses:
 *       200:
 *         description: Customer list
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/", controller.listCustomers);

/**
 * @openapi
 * /api/manager/customers/{customerId}:
 *   get:
 *     tags:
 *       - Customer Management
 *     summary: Get a customer account
 *     description: Returns the customer's profile (status includes Frozen), branch, tier, and their account (number, balance).
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Customer detail including account info
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer not found
 */
router.get("/:customerId", controller.getCustomer);

/**
 * @openapi
 * /api/manager/customers/{customerId}:
 *   patch:
 *     tags:
 *       - Customer Management
 *     summary: Update a customer account
 *     description: Updates account details such as branch, tier, name, email, password, or status.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateCustomerInput'
 *     responses:
 *       200:
 *         description: Customer updated successfully
 *       400:
 *         description: Validation failed or email already registered
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer, branch, or tier not found
 */
router.patch("/:customerId", controller.updateCustomer);

/**
 * @openapi
 * /api/manager/customers/{customerId}/status:
 *   patch:
 *     tags:
 *       - Customer Management
 *     summary: Update customer status
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateCustomerStatusInput'
 *     responses:
 *       200:
 *         description: Customer status updated successfully
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer not found
 */
router.patch("/:customerId/status", controller.updateCustomerStatus);

/**
 * @openapi
 * /api/manager/customers/{customerId}/approve:
 *   patch:
 *     tags:
 *       - Customer Management
 *     summary: Approve a customer account
 *     description: Sets customer status to Active.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Customer approved successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer not found
 */
router.patch("/:customerId/approve", controller.approveCustomer);

/**
 * @openapi
 * /api/manager/customers/{customerId}/reject:
 *   patch:
 *     tags:
 *       - Customer Management
 *     summary: Reject a customer account
 *     description: Sets customer status to Rejected.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Customer rejected successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer not found
 */
router.patch("/:customerId/reject", controller.rejectCustomer);

/**
 * @openapi
 * /api/manager/customers/{customerId}/freeze:
 *   post:
 *     tags:
 *       - Customer Management
 *     summary: Freeze a customer's account
 *     description: >
 *       Sets the customer's status to Frozen. A frozen customer is blocked from all
 *       deposits, withdrawals, and transfers (both sending and receiving) until
 *       unfrozen. Only Active customers can be frozen. Emits an `account:frozen`
 *       Socket.IO event to the monitoring dashboard and records an immutable
 *       audit-log entry.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AccountActionInput'
 *     responses:
 *       200:
 *         description: Account frozen successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer or account not found
 *       409:
 *         description: Account is already frozen
 */
router.post("/:customerId/freeze", controller.freezeAccount);

/**
 * @openapi
 * /api/manager/customers/{customerId}/unfreeze:
 *   post:
 *     tags:
 *       - Customer Management
 *     summary: Unfreeze a customer's account
 *     description: >
 *       Restores the customer's status to Active so they can transact again. Only
 *       Frozen customers can be unfrozen. Emits an `account:unfrozen` Socket.IO
 *       event to the monitoring dashboard and records an immutable audit-log entry.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AccountActionInput'
 *     responses:
 *       200:
 *         description: Account unfrozen successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer or account not found
 *       409:
 *         description: Account is not frozen
 */
router.post("/:customerId/unfreeze", controller.unfreezeAccount);

/**
 * @openapi
 * /api/manager/customers/{customerId}/tier:
 *   patch:
 *     tags:
 *       - Customer Management
 *     summary: Manually override a customer's account tier
 *     description: >
 *       Sets the customer's tier directly, bypassing the automated tier-evaluation
 *       thresholds (upgrade or downgrade). The change is recorded in the immutable
 *       audit log as a manual override, including the acting manager and reason.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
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
 *               - tierId
 *             properties:
 *               tierId:
 *                 type: string
 *                 format: uuid
 *               reason:
 *                 type: string
 *                 maxLength: 500
 *     responses:
 *       200:
 *         description: Customer tier overridden successfully
 *       400:
 *         description: Validation failed or customer already on this tier
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer or tier not found
 */
router.patch("/:customerId/tier", controller.overrideTier);

/**
 * @openapi
 * /api/manager/customers/{customerId}:
 *   delete:
 *     tags:
 *       - Customer Management
 *     summary: Delete a customer account
 *     description: >
 *       Permanently deletes a customer and their (empty) account. Only allowed for
 *       customers with no transaction history — otherwise returns 409 to protect the
 *       financial/audit trail (freeze the account instead).
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Customer deleted successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Customer not found
 *       409:
 *         description: Customer has transaction history and cannot be deleted
 */
router.delete("/:customerId", controller.deleteCustomer);

export default router;
