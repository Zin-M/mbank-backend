/** BullMQ queue + job identifiers for the automated tier-evaluation batch job. */
export const TIER_EVALUATION_QUEUE = "tier-evaluation";

/** Job name for a single evaluation run (scheduled or manually triggered). */
export const TIER_EVALUATION_JOB = "evaluate-tiers";

// A fixed id makes (re)scheduling idempotent — restarting never stacks duplicate crons.
export const TIER_EVALUATION_REPEAT_JOB_ID = "tier-evaluation-daily";
