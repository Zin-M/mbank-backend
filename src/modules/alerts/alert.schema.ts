import { z } from "zod";

export const alertTypeSchema = z.enum(["High_Value_Transaction", "Suspicious_Activity"]);
export const alertResolutionStatusSchema = z.enum(["Open", "Resolved", "Dismissed"]);

export const alertIdParamSchema = z.object({
  alertId: z.string().uuid({ message: "A valid alert ID is required" }),
});

export const listAlertsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  resolutionStatus: alertResolutionStatusSchema.optional(),
  alertType: alertTypeSchema.optional(),
  customerId: z.string().uuid({ message: "A valid customer ID is required" }).optional(),
});

export const resolveAlertSchema = z.object({
  // A resolution moves an alert out of the Open queue; Dismissed = a false positive.
  status: z.enum(["Resolved", "Dismissed"]),
  note: z.string().trim().min(1).max(500).optional(),
});

export type ListAlertsQueryInput = z.infer<typeof listAlertsQuerySchema>;
export type ResolveAlertInput = z.infer<typeof resolveAlertSchema>;
