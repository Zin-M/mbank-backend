import dotenv from "dotenv";

dotenv.config();

/**
 * Parse the TRUST_PROXY env var for Express's `trust proxy` setting.
 * - unset            -> 1  (typical: one reverse proxy such as nginx in front)
 * - "true" / "false" -> boolean
 * - an integer       -> number of proxy hops to trust
 * - anything else     -> passed through (e.g. "loopback, 10.0.0.0/8")
 * A specific hop count is preferred over `true`, which express-rate-limit
 * rejects as too permissive.
 */
function parseTrustProxy(value: string | undefined): boolean | number | string {
  if (value === undefined || value.trim() === "") return 1;
  const v = value.trim();
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^\d+$/.test(v)) return parseInt(v, 10);
  return v;
}

const config = {
  // Server
  PORT: parseInt(process.env.PORT || "3000", 10),
  DATABASE_URL: process.env.DATABASE_URL ?? "",
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "*",
  NODE_ENV: process.env.NODE_ENV ?? "development",
  // Number of reverse-proxy hops to trust (nginx, load balancer, CDN).
  TRUST_PROXY: parseTrustProxy(process.env.TRUST_PROXY),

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

  // Redis (BullMQ background jobs)
  REDIS_HOST: process.env.REDIS_HOST ?? "127.0.0.1",
  REDIS_PORT: parseInt(process.env.REDIS_PORT || "6379", 10),
  REDIS_PASSWORD: process.env.REDIS_PASSWORD || undefined,

  // Automated tier evaluation — cron pattern (default: daily at 02:00 off-peak)
  TIER_EVALUATION_CRON: process.env.TIER_EVALUATION_CRON ?? "0 2 * * *",
  TIER_EVALUATION_TIMEZONE: process.env.TIER_EVALUATION_TIMEZONE ?? "UTC",

  // Bull-Board dashboard (HTTP Basic Auth) — CHANGE THESE IN PRODUCTION
  BULL_BOARD_USER: process.env.BULL_BOARD_USER ?? "admin",
  BULL_BOARD_PASS: process.env.BULL_BOARD_PASS ?? "admin",
};

export default config;
