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

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL! });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter } as any);

/**
 * Gracefully disconnect Prisma when the process is terminated.
 */
const handleDisconnect = async () => {
  console.log("🔌 Disconnecting Prisma client...");
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", handleDisconnect);
process.on("SIGTERM", handleDisconnect);

export default prisma;
