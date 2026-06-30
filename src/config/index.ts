import dotenv from "dotenv";

// Load .env file into process.env
dotenv.config();

/**
 * Application configuration loaded from environment variables.
 * Falls back to sensible defaults for local development.
 */
const config = {
  /** HTTP server port */
  PORT: parseInt(process.env.PORT || "3000", 10),

  /** PostgreSQL connection string used by Prisma */
  DATABASE_URL: process.env.DATABASE_URL ?? "",

  /** Allowed CORS origin(s) — use a specific domain in production */
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "*",

  /** Current runtime environment */
  NODE_ENV: process.env.NODE_ENV ?? "development",
} as const;

export default config;
