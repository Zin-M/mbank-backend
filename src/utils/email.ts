import nodemailer from "nodemailer";
import config from "../config/index.js";

const createTransporter = () => {
  return nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_PORT === 465,
    auth: {
      user: config.SMTP_USER,
      pass: config.SMTP_PASS,
    },
  });
};

/** Shared branded shell so every MBank email looks consistent. */
const renderShell = (heading: string, bodyHtml: string): string => `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
    <div style="background-color: #0056b3; padding: 20px; text-align: center; color: white;">
      <h2 style="margin: 0;">${heading}</h2>
    </div>
    <div style="padding: 20px; border: 1px solid #ddd; border-top: none;">
      ${bodyHtml}
      <p style="color: #666; font-size: 12px; margin-top: 30px;">
        This is an automated message from MBank. Please do not reply.
      </p>
    </div>
  </div>
`;

const sendMail = async (to: string, subject: string, html: string): Promise<void> => {
  const transporter = createTransporter();
  await transporter.sendMail({
    from: `"MBank" <${config.SMTP_FROM}>`,
    to,
    subject,
    html,
  });
};

export const sendOtpEmail = async (to: string, otp: string, customerName: string): Promise<void> => {
  const html = renderShell(
    "MBank Security",
    `
      <p>Hello ${customerName},</p>
      <p>Your one-time password (OTP) for verification is:</p>
      <div style="background-color: #f4f4f4; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; margin: 20px 0;">
        ${otp}
      </div>
      <p>This code will expire in ${config.OTP_EXPIRY_MINUTES} minutes.</p>
      <p style="color: #666; font-size: 12px;">If you didn't request this, please ignore this email.</p>
    `,
  );

  await sendMail(to, "Your Verification Code", html);
};

export const sendPasswordResetEmail = async (
  to: string,
  otp: string,
  customerName: string,
): Promise<void> => {
  const html = renderShell(
    "Password Reset",
    `
      <p>Hello ${customerName},</p>
      <p>We received a request to reset your MBank password. Use the one-time code below to continue:</p>
      <div style="background-color: #f4f4f4; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; margin: 20px 0;">
        ${otp}
      </div>
      <p>This code will expire in ${config.OTP_EXPIRY_MINUTES} minutes.</p>
      <p style="color: #666; font-size: 12px;">If you didn't request a password reset, you can safely ignore this email — your password will not change.</p>
    `,
  );

  await sendMail(to, "Reset your MBank password", html);
};

// ─── Account status change ───────────────────────────

export type AccountStatusEvent =
  | "approved"
  | "rejected"
  | "frozen"
  | "unfrozen"
  | "status_changed";

export interface AccountStatusEmailInput {
  event: AccountStatusEvent;
  /** Raw new status, used for the generic "status_changed" case. */
  newStatus: string;
  reason?: string | null;
}

const STATUS_COPY: Record<
  AccountStatusEvent,
  (newStatus: string) => { subject: string; heading: string; intro: string }
> = {
  approved: () => ({
    subject: "Your MBank account has been approved",
    heading: "Account Approved 🎉",
    intro:
      "Good news — your account has been approved and is now active. You can log in and start banking right away.",
  }),
  rejected: () => ({
    subject: "Update on your MBank account application",
    heading: "Application Declined",
    intro: "We're sorry, but your account application has not been approved.",
  }),
  frozen: () => ({
    subject: "Your MBank account has been frozen",
    heading: "Account Frozen",
    intro:
      "Your account has been temporarily frozen. While it is frozen, deposits, withdrawals, and transfers are blocked. Please contact support if you have any questions.",
  }),
  unfrozen: () => ({
    subject: "Your MBank account has been reactivated",
    heading: "Account Reactivated",
    intro:
      "Your account has been unfrozen and is active again. You can resume banking as normal.",
  }),
  status_changed: (newStatus) => ({
    subject: "Your MBank account status has changed",
    heading: "Account Status Updated",
    intro: `Your account status has been updated to <strong>${newStatus}</strong>.`,
  }),
};

export const sendAccountStatusEmail = async (
  to: string,
  customerName: string,
  input: AccountStatusEmailInput,
): Promise<void> => {
  const copy = STATUS_COPY[input.event](input.newStatus);
  const reasonHtml = input.reason
    ? `<p style="margin-top: 16px;"><strong>Reason:</strong> ${input.reason}</p>`
    : "";

  const html = renderShell(
    copy.heading,
    `
      <p>Hello ${customerName},</p>
      <p>${copy.intro}</p>
      ${reasonHtml}
    `,
  );

  await sendMail(to, copy.subject, html);
};

// ─── Account tier change ─────────────────────────────

export interface TierChangeEmailInput {
  fromTier: string;
  toTier: string;
  /** true = automated evaluation upgrade; false = manual manager change. */
  automated: boolean;
  reason?: string | null;
}

export const sendTierChangeEmail = async (
  to: string,
  customerName: string,
  input: TierChangeEmailInput,
): Promise<void> => {
  const heading = input.automated ? "Tier Upgrade 🎉" : "Account Tier Updated";
  const subject = input.automated
    ? `You've been upgraded to ${input.toTier}`
    : "Your MBank account tier has changed";
  const intro = input.automated
    ? `Congratulations! Based on your account activity, you've been upgraded from <strong>${input.fromTier}</strong> to <strong>${input.toTier}</strong>. Your new daily limits and benefits are effective immediately.`
    : `Your account tier has been changed from <strong>${input.fromTier}</strong> to <strong>${input.toTier}</strong> by our team.`;
  const reasonHtml = input.reason
    ? `<p style="margin-top: 16px;"><strong>Note:</strong> ${input.reason}</p>`
    : "";

  const html = renderShell(
    heading,
    `
      <p>Hello ${customerName},</p>
      <p>${intro}</p>
      ${reasonHtml}
    `,
  );

  await sendMail(to, subject, html);
};
