import { z } from "zod";

export const auditActorTypeSchema = z.enum(["Manager", "Customer", "System"]);

export const listAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  actionType: z.string().trim().min(1).optional(),
  actorType: auditActorTypeSchema.optional(),
  targetType: z.string().trim().min(1).optional(),
  targetId: z.string().trim().min(1).optional(),
  customerId: z.string().uuid({ message: "A valid customer ID is required" }).optional(),
  managerId: z.string().uuid({ message: "A valid manager ID is required" }).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export type ListAuditLogsQueryInput = z.infer<typeof listAuditLogsQuerySchema>;
