import { Queue, Worker } from "bullmq";
import type { Job } from "bullmq";
import { redisConnection } from "../../queue/connection.js";
import config from "../../config/index.js";
import { TierEvaluationService } from "./tier-evaluation.service.js";
import type { TierEvaluationSummary } from "./tier-evaluation.service.js";
import {
  TIER_EVALUATION_QUEUE,
  TIER_EVALUATION_JOB,
  TIER_EVALUATION_REPEAT_JOB_ID,
} from "./tier-evaluation.constants.js";

/**
 * Queue for the automated tier-evaluation batch job.
 *
 * The Queue singleton is safe to import anywhere (Bull-Board needs it). The Worker
 * is only spun up by `startTierEvaluationWorker()` from the server entrypoint, so
 * importing this module elsewhere (e.g. scripts) never starts a consumer.
 */
export const tierEvaluationQueue = new Queue(TIER_EVALUATION_QUEUE, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 30_000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 200 },
  },
});

tierEvaluationQueue.on("error", (err) => {
  console.error("❌ Tier-evaluation queue error:", err.message);
});

let worker: Worker<unknown, TierEvaluationSummary> | null = null;

/** Start the worker that consumes tier-evaluation jobs. Call once, from the server. */
export function startTierEvaluationWorker(): Worker<unknown, TierEvaluationSummary> {
  if (worker) return worker;

  const service = new TierEvaluationService();

  worker = new Worker<unknown, TierEvaluationSummary>(
    TIER_EVALUATION_QUEUE,
    async (job: Job) => {
      console.log(`⚙️  Running tier evaluation (job ${job.id})...`);
      const summary = await service.run();
      console.log(
        `✅ Tier evaluation done: ${summary.upgraded} upgraded / ${summary.customersEvaluated} evaluated (${summary.durationMs}ms)`,
      );
      return summary;
    },
    { connection: redisConnection, concurrency: 1 },
  );

  worker.on("failed", (job, err) => {
    console.error(`❌ Tier-evaluation job ${job?.id} failed:`, err.message);
  });
  worker.on("error", (err) => {
    console.error("❌ Tier-evaluation worker error:", err.message);
  });

  return worker;
}

/**
 * Register (or update) the daily repeatable schedule. Idempotent: keyed on a stable
 * scheduler id, so restarts never stack duplicate crons.
 */
export async function scheduleTierEvaluation(): Promise<void> {
  await tierEvaluationQueue.upsertJobScheduler(
    TIER_EVALUATION_REPEAT_JOB_ID,
    { pattern: config.TIER_EVALUATION_CRON, tz: config.TIER_EVALUATION_TIMEZONE },
    { name: TIER_EVALUATION_JOB },
  );
  console.log(
    `🗓️  Tier evaluation scheduled: "${config.TIER_EVALUATION_CRON}" (${config.TIER_EVALUATION_TIMEZONE})`,
  );
}

/** Enqueue an immediate evaluation run (used by the manual-trigger endpoint). */
export async function enqueueTierEvaluationNow(triggeredBy: string): Promise<string> {
  const job = await tierEvaluationQueue.add(
    TIER_EVALUATION_JOB,
    { triggeredBy, manual: true },
    { removeOnComplete: { count: 100 }, removeOnFail: { count: 200 } },
  );
  return job.id!;
}

/** Close worker + queue connections for graceful shutdown. */
export async function closeTierEvaluation(): Promise<void> {
  await worker?.close();
  await tierEvaluationQueue.close();
}
