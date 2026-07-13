import type { ConnectionOptions } from "bullmq";
import config from "../config/index.js";

// Plain options (not a shared IORedis instance) so BullMQ manages its own connections
// and applies worker-safe defaults (e.g. maxRetriesPerRequest: null).
export const redisConnection: ConnectionOptions = {
  host: config.REDIS_HOST,
  port: config.REDIS_PORT,
  ...(config.REDIS_PASSWORD ? { password: config.REDIS_PASSWORD } : {}),
};
