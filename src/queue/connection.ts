import type { ConnectionOptions } from "bullmq";
import config from "../config/index.js";

/**
 * Shared Redis connection options for every BullMQ queue and worker.
 *
 * We pass plain options (not a shared IORedis instance) so BullMQ manages its
 * own connections and applies worker-safe defaults (e.g. maxRetriesPerRequest: null).
 */
export const redisConnection: ConnectionOptions = {
  host: config.REDIS_HOST,
  port: config.REDIS_PORT,
  ...(config.REDIS_PASSWORD ? { password: config.REDIS_PASSWORD } : {}),
};
