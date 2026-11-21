import { z } from "zod";

export const reportFormatSchema = z.enum(["csv", "json"]).default("json");

// Optional date-range bounds; when both are supplied `from` must not be after `to`.
const dateRangeShape = {
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  format: reportFormatSchema,
};

const rangeOrder = (data: { from?: Date; to?: Date }) =>
  !data.from || !data.to || data.from <= data.to;
const rangeOrderError = { message: "`from` must be on or before `to`", path: ["from"] };

export const statementQuerySchema = z
  .object(dateRangeShape)
  .refine(rangeOrder, rangeOrderError);

export const auditReportQuerySchema = z
  .object({
    ...dateRangeShape,
    actionType: z.string().trim().min(1).optional(),
    actorType: z.enum(["Manager", "Customer", "System"]).optional(),
  })
  .refine(rangeOrder, rangeOrderError);

export const kycPendingQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  format: reportFormatSchema,
});

export const alertReportQuerySchema = z
  .object(dateRangeShape)
  .refine(rangeOrder, rangeOrderError);

export const tierUpgradeReportQuerySchema = z
  .object(dateRangeShape)
  .refine(rangeOrder, rangeOrderError);

export type ReportFormat = z.infer<typeof reportFormatSchema>;
export type StatementQuery = z.infer<typeof statementQuerySchema>;
export type AuditReportQuery = z.infer<typeof auditReportQuerySchema>;
export type KycPendingQuery = z.infer<typeof kycPendingQuerySchema>;
export type AlertReportQuery = z.infer<typeof alertReportQuerySchema>;
export type TierUpgradeReportQuery = z.infer<typeof tierUpgradeReportQuerySchema>;
