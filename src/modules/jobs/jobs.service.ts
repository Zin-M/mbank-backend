import { HttpError } from "../../utils/http-error.js";
import {
  tierEvaluationQueue,
  enqueueTierEvaluationNow,
} from "../../jobs/tier-evaluation/tier-evaluation.queue.js";

export class JobsService {
  /** Enqueue an immediate tier-evaluation run and return its job id. */
  async triggerTierEvaluation(triggeredBy: string) {
    const jobId = await enqueueTierEvaluationNow(triggeredBy);
    return { jobId, queue: tierEvaluationQueue.name, status: "queued" as const };
  }

  /** Inspect a tier-evaluation job's live state and result. */
  async getTierEvaluationJob(jobId: string) {
    const job = await tierEvaluationQueue.getJob(jobId);
    if (!job) {
      throw new HttpError(404, "Job not found");
    }

    const state = await job.getState();

    return {
      id: job.id,
      name: job.name,
      state,
      attemptsMade: job.attemptsMade,
      progress: job.progress,
      data: job.data,
      returnValue: job.returnvalue ?? null,
      failedReason: job.failedReason ?? null,
      createdAt: job.timestamp ? new Date(job.timestamp).toISOString() : null,
      processedAt: job.processedOn ? new Date(job.processedOn).toISOString() : null,
      finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
    };
  }
}
