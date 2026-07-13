import bcrypt from "bcrypt";
import { CustomerRepository, OtpRepository } from "./auth.repository.js";
import {
  registerSchema,
  loginSchema,
  verifyOtpSchema,
  resendOtpSchema,
  refreshTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "./auth.schema.js";
import type {
  RegisterInput,
  LoginInput,
  VerifyOtpInput,
  ResendOtpInput,
  RefreshTokenInput,
  ForgotPasswordInput,
  ResetPasswordInput
} from "./auth.schema.js";
import { generateTokens, verifyRefreshToken } from "../../utils/jwt.js";
import { sendOtpEmail, sendPasswordResetEmail } from "../../utils/email.js";
import config from "../../config/index.js";
import prisma from "../../prisma/client.js";
import { HttpError } from "../../utils/http-error.js";
import { emitCustomerRegistered } from "../../realtime/monitor.js";

export class AuthService {
  private customerRepo: CustomerRepository;
  private otpRepo: OtpRepository;

  constructor() {
    this.customerRepo = new CustomerRepository();
    this.otpRepo = new OtpRepository();
  }

  async register(data: RegisterInput) {
    const validated = registerSchema.parse(data);

    const existingCustomer = await this.customerRepo.findByEmail(validated.email);
    if (existingCustomer) {
      throw new HttpError(400, "Email is already registered");
    }

    const passwordHash = await bcrypt.hash(validated.password, 12);

    // The customer chooses their branch at registration (see GET /api/branches).
    const branch = await prisma.branch.findUnique({
      where: { id: validated.branchId },
      select: { id: true },
    });
    if (!branch) {
      throw new HttpError(404, "Selected branch not found");
    }

    // New customers start on the entry tier (lowest qualifying thresholds).
    // Automated tier evaluation promotes them from here.
    let tier = await prisma.accountTier.findFirst({
      orderBy: [{ qualifyingDepositVolume: "asc" }, { maxDailyAmount: "asc" }],
    });
    if (!tier) {
      tier = await prisma.accountTier.create({
        data: { name: "Basic", maxDailyAmount: 1000, maxDailyCount: 5 }
      });
    }

    const customer = await this.customerRepo.create({
      branchId: branch.id,
      tierId: tier.id,
      fullName: validated.fullName,
      email: validated.email,
      passwordHash,
    });

    await this.createAccountForCustomer(customer.id);

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + config.OTP_EXPIRY_MINUTES * 60 * 1000);

    await this.otpRepo.create({
      customerId: customer.id,
      code: otpCode,
      expiresAt,
    });

    await sendOtpEmail(customer.email, otpCode, customer.fullName).catch((err) => {
      console.error("Failed to send OTP email:", err);
    });

    return {
      customerId: customer.id,
      email: customer.email,
      message: "OTP sent to your email",
    };
  }

  async verifyOtp(data: VerifyOtpInput) {
    const validated = verifyOtpSchema.parse(data);

    const customer = await this.customerRepo.findByEmail(validated.email);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    if (customer.status !== "Unverified") {
      throw new HttpError(400, "Customer is already verified");
    }

    const latestOtp = await this.otpRepo.findLatestByCustomerId(customer.id);
    if (!latestOtp) {
      throw new HttpError(400, "No OTP found. Please request a new one.");
    }

    if (latestOtp.code !== validated.otp) {
      throw new HttpError(400, "Invalid OTP");
    }

    if (new Date() > latestOtp.expiresAt) {
      throw new HttpError(400, "OTP has expired. Please request a new one.");
    }

    await this.otpRepo.markAsUsed(latestOtp.id);
    await this.customerRepo.updateStatus(customer.id, "Pending_Approval");

    // Notify branch staff + admins that a verified customer is awaiting approval.
    emitCustomerRegistered({
      customerId: customer.id,
      customerName: customer.fullName,
      email: customer.email,
      branchId: customer.branchId,
      status: "Pending_Approval",
      at: new Date().toISOString(),
    });

    return { message: "Email verified successfully. Your account is pending approval." };
  }

  async resendOtp(data: ResendOtpInput) {
    const validated = resendOtpSchema.parse(data);

    const customer = await this.customerRepo.findByEmail(validated.email);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    if (customer.status !== "Unverified") {
      throw new HttpError(400, "Customer is already verified");
    }

    await this.otpRepo.invalidateAll(customer.id);

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + config.OTP_EXPIRY_MINUTES * 60 * 1000);

    await this.otpRepo.create({
      customerId: customer.id,
      code: otpCode,
      expiresAt,
    });

    await sendOtpEmail(customer.email, otpCode, customer.fullName).catch((err) => {
      console.error("Failed to send OTP email:", err);
    });

    return { message: "OTP resent to your email" };
  }

  // Always returns the same generic message whether or not the email exists, so the
  // endpoint can't be used to enumerate which emails have accounts.
  async forgotPassword(data: ForgotPasswordInput) {
    const validated = forgotPasswordSchema.parse(data);

    const genericMessage =
      "If an account exists for that email, a password reset code has been sent.";

    const customer = await this.customerRepo.findByEmail(validated.email);
    if (!customer) {
      return { message: genericMessage };
    }

    // One live reset code at a time.
    await this.otpRepo.invalidateAllReset(customer.id);

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + config.OTP_EXPIRY_MINUTES * 60 * 1000);

    await this.otpRepo.createReset({
      customerId: customer.id,
      code: otpCode,
      expiresAt,
    });

    await sendPasswordResetEmail(customer.email, otpCode, customer.fullName).catch((err) => {
      console.error("Failed to send password reset email:", err);
    });

    return { message: genericMessage };
  }

  async resetPassword(data: ResetPasswordInput) {
    const validated = resetPasswordSchema.parse(data);

    const customer = await this.customerRepo.findByEmail(validated.email);
    // Uniform error regardless of whether the email or the code is the problem.
    const invalid = () => new HttpError(400, "Invalid or expired reset code");

    if (!customer) {
      throw invalid();
    }

    const latestOtp = await this.otpRepo.findLatestResetByCustomerId(customer.id);
    if (!latestOtp || latestOtp.code !== validated.otp) {
      throw invalid();
    }
    if (new Date() > latestOtp.expiresAt) {
      throw invalid();
    }

    const passwordHash = await bcrypt.hash(validated.newPassword, 12);
    await this.customerRepo.updatePassword(customer.id, passwordHash);

    await this.otpRepo.markAsUsed(latestOtp.id);
    await this.otpRepo.invalidateAllReset(customer.id);

    return { message: "Password has been reset successfully. You can now log in." };
  }

  async login(data: LoginInput) {
    const validated = loginSchema.parse(data);

    const customer = await this.customerRepo.findByEmail(validated.email);
    if (!customer) {
      throw new HttpError(400, "Invalid credentials");
    }

    const isValidPassword = await bcrypt.compare(validated.password, customer.passwordHash);
    if (!isValidPassword) {
      throw new HttpError(400, "Invalid credentials");
    }

    if (customer.status === "Unverified") {
      throw new HttpError(403, "Please verify your email first");
    }
    if (customer.status === "Pending_Approval") {
      throw new HttpError(403, "Your account is pending approval");
    }
    if (customer.status === "Rejected") {
      throw new HttpError(403, "Your account has been rejected");
    }

    const tokens = generateTokens({ customerId: customer.id, email: customer.email });

    return {
      ...tokens,
      customer: {
        id: customer.id,
        fullName: customer.fullName,
        email: customer.email,
        status: customer.status,
      },
    };
  }

  async refreshToken(data: RefreshTokenInput) {
    const validated = refreshTokenSchema.parse(data);

    const payload = verifyRefreshToken(validated.refreshToken);
    
    const customer = await this.customerRepo.findById(payload.customerId);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    if (customer.status !== "Active") {
      throw new HttpError(403, "Account is not active");
    }

    const tokens = generateTokens({ customerId: customer.id, email: customer.email });

    return tokens;
  }

  private async createAccountForCustomer(customerId: string) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const accountNumber = this.generateAccountNumber();

      try {
        return await prisma.account.create({
          data: { customerId, accountNumber },
        });
      } catch (error: any) {
        if (error?.code === "P2002") {
          continue;
        }
        throw error;
      }
    }

    throw new HttpError(500, "Failed to allocate an account number");
  }

  private generateAccountNumber(): string {
    const random = Math.floor(1000000000 + Math.random() * 9000000000);
    return `10${random}`;
  }
}
