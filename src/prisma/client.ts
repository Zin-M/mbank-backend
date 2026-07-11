import { PrismaClient } from "../generated/prisma/client.js";

/**
 * Singleton PrismaClient instance shared across the application.
 * Avoids creating multiple connections during development hot-reloads.
 *
 * Prisma v7 requires explicit connection config — using `accelerateUrl`
 * for Prisma Postgres (prisma+postgres://) connection strings.
 */
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";

// Conservative pool size + idle timeout: this app connects to a pooled/shared
// Postgres instance with a limited connection budget, and other clients (e.g. a
// local DB GUI) may also be connected. A smaller pool that recycles idle
// connections is less likely to exhaust that shared budget than the pg default
// (max: 10, no idle timeout).
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL!,
  max: 5,
  idleTimeoutMillis: 10_000,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter } as any);

/**
 * Gracefully disconnect Prisma when the process is terminated.
 *
 * Also handles SIGUSR2 — the signal nodemon sends on every hot-reload restart
 * (not SIGINT/SIGTERM). Without this, each dev-server restart leaked a
 * connection in the remote pool instead of closing it, eventually exhausting
 * it ("Unable to start a transaction in the given time"). nodemon expects the
 * process to re-signal itself once cleanup is done so it can complete the
 * restart, per https://github.com/remy/nodemon#config.
 */
const handleDisconnect = async (exit: boolean) => {
  console.log("🔌 Disconnecting Prisma client...");
  await prisma.$disconnect();
  if (exit) {
    process.exit(0);
  } else {
    process.kill(process.pid, "SIGUSR2");
  }
};

process.on("SIGINT", () => void handleDisconnect(true));
process.on("SIGTERM", () => void handleDisconnect(true));
process.once("SIGUSR2", () => void handleDisconnect(false));

export default prisma;
