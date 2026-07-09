import dotenv from "dotenv";

// Load .env file into process.env
dotenv.config();

/**
 * Application configuration loaded from environment variables.
 * Falls back to sensible defaults for local development.
 */
const config = {
  // Server
  PORT: parseInt(process.env.PORT || "3000", 10),
  DATABASE_URL: process.env.DATABASE_URL ?? "",
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "*",
  NODE_ENV: process.env.NODE_ENV ?? "development",

  // JWT
  JWT_SECRET: process.env.JWT_SECRET ?? "mbank-jwt-secret-change-me",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? "15m",
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET ?? "mbank-refresh-secret-change-me",
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN ?? "7d",

  // SMTP (Gmail)
  SMTP_HOST: process.env.SMTP_HOST ?? "smtp.gmail.com",
  SMTP_PORT: parseInt(process.env.SMTP_PORT || "587", 10),
  SMTP_USER: process.env.SMTP_USER ?? "",
  SMTP_PASS: process.env.SMTP_PASS ?? "",
  SMTP_FROM: process.env.SMTP_FROM ?? process.env.SMTP_USER ?? "noreply@mbank.com",

  // OTP
  OTP_EXPIRY_MINUTES: parseInt(process.env.OTP_EXPIRY_MINUTES || "5", 10),

  // Monitoring — transactions at or above this amount raise a high-value alert
  HIGH_VALUE_ALERT_THRESHOLD: parseInt(process.env.HIGH_VALUE_ALERT_THRESHOLD || "10000", 10),
};

export default config;
