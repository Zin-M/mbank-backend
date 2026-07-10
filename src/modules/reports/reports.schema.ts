import { z } from "zod";

/** Output format shared by every report endpoint. */
export const reportFormatSchema = z.enum(["csv", "json"]).default("json");

/**
 * A closed date range where, when both bounds are supplied, `from` must not be
 * after `to`. Bounds are optional; each report applies its own default window.
 */
const dateRangeShape = {
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  format: reportFormatSchema,
};

const rangeOrder = (data: { from?: Date; to?: Date }) =>
  !data.from || !data.to || data.from <= data.to;
const rangeOrderError = { message: "`from` must be on or before `to`", path: ["from"] };

// ─── Customer: monthly e-statement ───────────────────

export const statementQuerySchema = z
  .object(dateRangeShape)
  .refine(rangeOrder, rangeOrderError);

// ─── Manager: audit & compliance export ──────────────

export const auditReportQuerySchema = z
  .object({
    ...dateRangeShape,
    actionType: z.string().trim().min(1).optional(),
    actorType: z.enum(["Manager", "Customer", "System"]).optional(),
  })
  .refine(rangeOrder, rangeOrderError);

// ─── Manager: KYC/AML pending queue ──────────────────

export const kycPendingQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  format: reportFormatSchema,
});

// ─── Manager: security alert summary ─────────────────

export const alertReportQuerySchema = z
  .object(dateRangeShape)
  .refine(rangeOrder, rangeOrderError);

// ─── Manager: automated tier-upgrade summary ─────────

export const tierUpgradeReportQuerySchema = z
  .object(dateRangeShape)
  .refine(rangeOrder, rangeOrderError);

export type ReportFormat = z.infer<typeof reportFormatSchema>;
export type StatementQuery = z.infer<typeof statementQuerySchema>;
export type AuditReportQuery = z.infer<typeof auditReportQuerySchema>;
export type KycPendingQuery = z.infer<typeof kycPendingQuerySchema>;
export type AlertReportQuery = z.infer<typeof alertReportQuerySchema>;
export type TierUpgradeReportQuery = z.infer<typeof tierUpgradeReportQuerySchema>;
