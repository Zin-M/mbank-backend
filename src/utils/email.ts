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

export const sendOtpEmail = async (to: string, otp: string, customerName: string): Promise<void> => {
  const transporter = createTransporter();

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #0056b3; padding: 20px; text-align: center; color: white;">
        <h2>MBank Security</h2>
      </div>
      <div style="padding: 20px; border: 1px solid #ddd; border-top: none;">
        <p>Hello ${customerName},</p>
        <p>Your one-time password (OTP) for verification is:</p>
        <div style="background-color: #f4f4f4; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; margin: 20px 0;">
          ${otp}
        </div>
        <p>This code will expire in ${config.OTP_EXPIRY_MINUTES} minutes.</p>
        <p style="color: #666; font-size: 12px; margin-top: 30px;">
          If you didn't request this, please ignore this email.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"MBank" <${config.SMTP_FROM}>`,
    to,
    subject: "Your Verification Code",
    html,
  });
};
