/** BullMQ queue + job identifiers for the automated tier-evaluation batch job. */
export const TIER_EVALUATION_QUEUE = "tier-evaluation";

/** Job name for a single evaluation run (scheduled or manually triggered). */
export const TIER_EVALUATION_JOB = "evaluate-tiers";

/**
 * Stable id for the daily repeatable scheduler entry. Using a fixed id makes
 * (re)scheduling idempotent — restarting the app never stacks duplicate crons.
 */
export const TIER_EVALUATION_REPEAT_JOB_ID = "tier-evaluation-daily";
