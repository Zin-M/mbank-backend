import { Router } from "express";
import { AuthController } from "./auth.controller.js";
import { loginLimiter, otpLimiter } from "../../middlewares/security.js";

const router = Router();
const controller = new AuthController();

/**
 * @openapi
 * components:
 *   schemas:
 *     RegisterInput:
 *       type: object
 *       required:
 *         - fullName
 *         - email
 *         - password
 *         - branchId
 *       properties:
 *         fullName:
 *           type: string
 *           minLength: 2
 *         email:
 *           type: string
 *           format: email
 *         password:
 *           type: string
 *           minLength: 8
 *         branchId:
 *           type: string
 *           format: uuid
 *           description: ID of the branch the customer selected (from GET /api/branches).
 *     LoginInput:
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
 *     VerifyOtpInput:
 *       type: object
 *       required:
 *         - email
 *         - otp
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *         otp:
 *           type: string
 *           minLength: 6
 *           maxLength: 6
 *     ResendOtpInput:
 *       type: object
 *       required:
 *         - email
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *     RefreshTokenInput:
 *       type: object
 *       required:
 *         - refreshToken
 *       properties:
 *         refreshToken:
 *           type: string
 *     ForgotPasswordInput:
 *       type: object
 *       required:
 *         - email
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *     ResetPasswordInput:
 *       type: object
 *       required:
 *         - email
 *         - otp
 *         - newPassword
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *         otp:
 *           type: string
 *           minLength: 6
 *           maxLength: 6
 *         newPassword:
 *           type: string
 *           minLength: 8
 */

/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Register a new customer
 *     description: Creates a new customer account and sends an OTP for verification.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterInput'
 *     responses:
 *       201:
 *         description: OTP sent to your email
 *       400:
 *         description: Validation failed or email already registered
 */
router.post("/register", otpLimiter, controller.register);

/**
 * @openapi
 * /api/auth/verify-otp:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Verify customer email with OTP
 *     description: Verifies the customer's email address using the OTP sent during registration. Status becomes Pending_Approval.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/VerifyOtpInput'
 *     responses:
 *       200:
 *         description: Email verified successfully. Your account is pending approval.
 *       400:
 *         description: Invalid OTP or expired
 */
router.post("/verify-otp", otpLimiter, controller.verifyOtp);

/**
 * @openapi
 * /api/auth/resend-otp:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Resend verification OTP
 *     description: Invalidates old OTPs and sends a new one.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ResendOtpInput'
 *     responses:
 *       200:
 *         description: OTP resent to your email
 *       400:
 *         description: Customer not found or already verified
 */
router.post("/resend-otp", otpLimiter, controller.resendOtp);

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Customer Login
 *     description: Authenticates an active customer and returns JWT tokens.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginInput'
 *     responses:
 *       200:
 *         description: Logged in successfully
 *       400:
 *         description: Invalid credentials or account not active
 */
router.post("/login", loginLimiter, controller.login);

/**
 * @openapi
 * /api/auth/refresh-token:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Refresh JWT Token
 *     description: Refreshes the access token using the refresh token.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RefreshTokenInput'
 *     responses:
 *       200:
 *         description: Token refreshed successfully
 *       400:
 *         description: Invalid or expired refresh token
 */
router.post("/refresh-token", controller.refreshToken);

/**
 * @openapi
 * /api/auth/forgot-password:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Request a password reset code
 *     description: |
 *       Emails a one-time password reset code to the account owner. Always responds
 *       with the same generic message whether or not the email is registered, to
 *       avoid revealing which emails have accounts.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ForgotPasswordInput'
 *     responses:
 *       200:
 *         description: If an account exists, a reset code has been sent
 *       400:
 *         description: Validation failed
 */
router.post("/forgot-password", otpLimiter, controller.forgotPassword);

/**
 * @openapi
 * /api/auth/reset-password:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Reset password using the emailed code
 *     description: Verifies the one-time reset code and sets a new password. The code is single-use and expires.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ResetPasswordInput'
 *     responses:
 *       200:
 *         description: Password has been reset successfully
 *       400:
 *         description: Validation failed or invalid/expired reset code
 */
router.post("/reset-password", otpLimiter, controller.resetPassword);

export default router;
