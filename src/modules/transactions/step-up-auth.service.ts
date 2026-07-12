import prisma from "../../prisma/client.js";
import config from "../../config/index.js";
import { HttpError } from "../../utils/http-error.js";
import { sendOtpEmail } from "../../utils/email.js";

/**
 * Step-up authentication for outbound transactions (spec Flow 2).
 *
 * When a withdrawal/transfer exceeds the customer's tier daily limits and the
 * tier has `requiresStepUpAuth`, the transaction is not rejected outright:
 * instead a one-time OTP (purpose = StepUp, separate from registration OTPs) is
 * emailed and the API answers 428 Precondition Required. The client repeats the
 * exact same request with `stepUpOtp` set; a valid code is consumed and the
 * transaction proceeds past the soft limit.
 */
export class StepUpAuthService {
  /** Don't email a fresh code more than once per this window (double-click guard). */
  private static readonly RESEND_COOLDOWN_MS = 60_000;

  /**
   * Issue (or re-use) a step-up OTP and reject the request with 428 so the
   * client can prompt for the code. Never returns.
   */
  async challenge(customer: { id: string; email: string; fullName: string }): Promise<never> {
    const existing = await prisma.otp.findFirst({
      where: {
        customerId: customer.id,
        purpose: "StepUp",
        isUsed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    const recentlySent =
      existing &&
      Date.now() - existing.createdAt.getTime() < StepUpAuthService.RESEND_COOLDOWN_MS;

    if (!recentlySent) {
      // One live step-up code at a time.
      await prisma.otp.updateMany({
        where: { customerId: customer.id, purpose: "StepUp", isUsed: false },
        data: { isUsed: true },
      });

      const code = Math.floor(100000 + Math.random() * 900000).toString();
      await prisma.otp.create({
        data: {
          customerId: customer.id,
          code,
          purpose: "StepUp",
          expiresAt: new Date(Date.now() + config.OTP_EXPIRY_MINUTES * 60 * 1000),
        },
      });

      await sendOtpEmail(customer.email, code, customer.fullName).catch((err) => {
        console.error("Failed to send step-up OTP email:", err);
      });
    }

    throw new HttpError(
      428,
      "Step-up verification required: this transaction exceeds your daily limit. An OTP has been sent to your email — repeat the request with it in 'stepUpOtp'.",
    );
  }

  /** Verify and consume a step-up OTP; throws 401 on any invalid/expired code. */
  async verify(customerId: string, code: string): Promise<void> {
    const otp = await prisma.otp.findFirst({
      where: { customerId, purpose: "StepUp", isUsed: false },
      orderBy: { createdAt: "desc" },
    });

    if (!otp || otp.code !== code) {
      throw new HttpError(401, "Invalid step-up OTP");
    }

    if (otp.expiresAt < new Date()) {
      throw new HttpError(401, "Step-up OTP has expired. Retry without 'stepUpOtp' to receive a new one.");
    }

    await prisma.otp.update({ where: { id: otp.id }, data: { isUsed: true } });
  }
}
