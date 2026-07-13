import { Router } from "express";
import { ManagerAuthController } from "./manager-auth.controller.js";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";
import { loginLimiter } from "../../middlewares/security.js";

const router = Router();
const controller = new ManagerAuthController();

/**
 * @openapi
 * components:
 *   schemas:
 *     ManagerLoginInput:
 *       type: object
 *       required:
 *         - email
 *         - password
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *         password:
 *           type: string
 *     CreateManagerInput:
 *       type: object
 *       required:
 *         - branchId
 *         - role
 *         - fullName
 *         - email
 *         - password
 *       properties:
 *         branchId:
 *           type: string
 *           format: uuid
 *         role:
 *           type: string
 *           enum: [Admin, Branch_Manager]
 *         fullName:
 *           type: string
 *           minLength: 2
 *         email:
 *           type: string
 *           format: email
 *         password:
 *           type: string
 *           minLength: 8
 *     UpdateManagerProfileInput:
 *       type: object
 *       required:
 *         - currentPassword
 *       properties:
 *         fullName:
 *           type: string
 *           minLength: 2
 *         currentPassword:
 *           type: string
 *         newPassword:
 *           type: string
 *           minLength: 8
 *     UpdateManagerInput:
 *       type: object
 *       properties:
 *         branchId:
 *           type: string
 *           format: uuid
 *         role:
 *           type: string
 *           enum: [Admin, Branch_Manager]
 *         fullName:
 *           type: string
 *           minLength: 2
 *         email:
 *           type: string
 *           format: email
 *         password:
 *           type: string
 *           minLength: 8
 *         isActive:
 *           type: boolean
 *     ManagerRefreshTokenInput:
 *       type: object
 *       required:
 *         - refreshToken
 *       properties:
 *         refreshToken:
 *           type: string
 */

/**
 * @openapi
 * /api/manager/login:
 *   post:
 *     tags:
 *       - Manager Auth
 *     summary: Manager Login
 *     description: Authenticates an active manager and returns JWT tokens.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ManagerLoginInput'
 *     responses:
 *       200:
 *         description: Logged in successfully
 *       400:
 *         description: Invalid credentials
 *       403:
 *         description: Account deactivated
 */
router.post("/login", loginLimiter, controller.login);

/**
 * @openapi
 * /api/manager/refresh-token:
 *   post:
 *     tags:
 *       - Manager Auth
 *     summary: Refresh Manager JWT Token
 *     description: Refreshes the manager access token using the refresh token.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ManagerRefreshTokenInput'
 *     responses:
 *       200:
 *         description: Token refreshed successfully
 *       400:
 *         description: Invalid or expired refresh token
 */
router.post("/refresh-token", controller.refreshToken);

/**
 * @openapi
 * /api/manager/create:
 *   post:
 *     tags:
 *       - Manager Auth
 *     summary: Create a new manager (Admin only)
 *     description: Only Admin-role managers can create new managers. Managers cannot self-register.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateManagerInput'
 *     responses:
 *       201:
 *         description: Manager created successfully
 *       400:
 *         description: Validation failed or email already registered
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden – Admin role required
 */
router.post(
  "/create",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.createManager,
);

/**
 * @openapi
 * /api/manager/managers:
 *   get:
 *     tags:
 *       - Manager Auth
 *     summary: List manager accounts (Admin only)
 *     description: Allows Admin-role managers to list manager accounts with optional filters.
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
 *         name: role
 *         schema:
 *           type: string
 *           enum: [Admin, Branch_Manager]
 *       - in: query
 *         name: branchId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Active, Inactive]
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
 *         name: search
 *         schema:
 *           type: string
 *         description: General case-insensitive match across full name and email.
 *     responses:
 *       200:
 *         description: Manager list
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden – Admin role required
 */
router.get(
  "/managers",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.listManagers,
);

/**
 * @openapi
 * /api/manager/managers/{managerId}:
 *   patch:
 *     tags:
 *       - Manager Auth
 *     summary: Update a manager account (Admin only)
 *     description: Allows Admin-role managers to update branch, role, name, email, password, or active status for a manager account.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: managerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateManagerInput'
 *     responses:
 *       200:
 *         description: Manager updated successfully
 *       400:
 *         description: Validation failed or email already registered
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden – Admin role required
 *       404:
 *         description: Manager or branch not found
 */
router.patch(
  "/managers/:managerId",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.updateManager,
);

/**
 * @openapi
 * /api/manager/managers/{managerId}:
 *   delete:
 *     tags:
 *       - Manager Auth
 *     summary: Delete a manager account (Admin only)
 *     description: Allows Admin-role managers to delete another manager account.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: managerId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Manager deleted successfully
 *       400:
 *         description: Admin cannot delete their own account
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden – Admin role required
 *       404:
 *         description: Manager not found
 */
router.delete(
  "/managers/:managerId",
  authenticateManager,
  authorizeRoles("Admin"),
  controller.deleteManager,
);

/**
 * @openapi
 * /api/manager/profile:
 *   get:
 *     tags:
 *       - Manager Auth
 *     summary: Get manager profile
 *     description: Returns the authenticated manager's profile information.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Manager profile
 *       401:
 *         description: Unauthorized
 */
router.get("/profile", authenticateManager, controller.getProfile);

/**
 * @openapi
 * /api/manager/profile:
 *   patch:
 *     tags:
 *       - Manager Auth
 *     summary: Update manager profile
 *     description: Allows manager to update their full name and/or password. Email cannot be changed.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateManagerProfileInput'
 *     responses:
 *       200:
 *         description: Profile updated successfully
 *       400:
 *         description: Validation failed or current password is incorrect
 *       401:
 *         description: Unauthorized
 */
router.patch("/profile", authenticateManager, controller.updateProfile);

export default router;
