import { z } from "zod";

const dateStringSchema = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: "Must be a valid date (e.g. 2026-07-01 or an ISO-8601 timestamp)",
});

/** Shared time-window query: last-N-days shortcut, or an explicit from/to range. */
export const chartWindowQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});

export const volumeTrendQuerySchema = chartWindowQuerySchema.extend({
  granularity: z.enum(["day", "week"]).default("day"),
});

/** Alerts summary: window is optional — omitted = all-time. */
export const alertsSummaryQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).optional(),
});

export type ChartWindowQueryInput = z.infer<typeof chartWindowQuerySchema>;
export type VolumeTrendQueryInput = z.infer<typeof volumeTrendQuerySchema>;
export type AlertsSummaryQueryInput = z.infer<typeof alertsSummaryQuerySchema>;
