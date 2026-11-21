import { AlertRepository } from "./alert.repository.js";
import {
  alertIdParamSchema,
  listAlertsQuerySchema,
  resolveAlertSchema,
} from "./alert.schema.js";
import { HttpError } from "../../utils/http-error.js";
import { AUDIT_ACTIONS } from "../audit/audit.constants.js";
import { emitAlert, emitAlertResolved } from "../../realtime/monitor.js";
import type { Prisma, AlertSeverity } from "../../generated/prisma/client.js";

export interface HighValueAlertInput {
  transactionId: string;
  customerId: string;
  branchId: string;
  transactionType: string;
  amount: string;
  accountNumber: string;
  customerName: string;
  severity: AlertSeverity;
  reason: string;
}

export class AlertService {
  private repo: AlertRepository;

  constructor() {
    this.repo = new AlertRepository();
  }

  // Best-effort: never throws, so a monitoring hiccup can't fail the already-committed
  // financial transaction that triggered the alert.
  async raiseHighValueAlert(input: HighValueAlertInput): Promise<void> {
    try {
      const alert = await this.repo.create({
        transactionId: input.transactionId,
        customerId: input.customerId,
        branchId: input.branchId,
        alertType: "High_Value_Transaction",
        severity: input.severity,
        reason: input.reason,
      });

      emitAlert({
        alertId: alert.id,
        transactionId: input.transactionId,
        type: input.transactionType,
        amount: input.amount,
        accountNumber: input.accountNumber,
        customerName: input.customerName,
        branchId: input.branchId,
        reason: input.reason,
        severity: input.severity === "Critical" ? "critical" : "high",
        at: new Date().toISOString(),
      });
    } catch (err) {
      console.error("Failed to raise security alert:", err);
    }
  }

  async listAlerts(managerId: string, query: unknown) {
    const manager = await this.getActiveManager(managerId);
    const validated = listAlertsQuerySchema.parse(query);

    const where: Prisma.SecurityAlertWhereInput = {};
    if (validated.resolutionStatus) where.resolutionStatus = validated.resolutionStatus;
    if (validated.alertType) where.alertType = validated.alertType;
    if (validated.customerId) where.customerId = validated.customerId;

    if (manager.role !== "Admin") {
      where.branchId = manager.branchId;
    }

    const { alerts, total } = await this.repo.list(where, validated.page, validated.limit);
    return {
      data: alerts,
      total,
      page: validated.page,
      limit: validated.limit,
      totalPages: Math.ceil(total / validated.limit),
    };
  }

  async getAlert(managerId: string, alertId: string) {
    const manager = await this.getActiveManager(managerId);
    const param = alertIdParamSchema.parse({ alertId });

    const alert = await this.repo.findById(param.alertId);
    if (!alert) {
      throw new HttpError(404, "Alert not found");
    }
    this.assertBranchAccess(manager, alert.branchId);
    return alert;
  }

  async resolveAlert(managerId: string, alertId: string, body: unknown, ipAddress?: string) {
    const manager = await this.getActiveManager(managerId);
    const param = alertIdParamSchema.parse({ alertId });
    const validated = resolveAlertSchema.parse(body);

    const existing = await this.repo.findById(param.alertId);
    if (!existing) {
      throw new HttpError(404, "Alert not found");
    }
    this.assertBranchAccess(manager, existing.branchId);

    const resolved = await this.repo.resolve(
      param.alertId,
      {
        resolutionStatus: validated.status,
        resolvedBy: manager.id,
        resolutionNote: validated.note,
      },
      {
        actorType: "Manager",
        managerId: manager.id,
        branchId: existing.branchId ?? manager.branchId,
        actionType:
          validated.status === "Resolved" ? AUDIT_ACTIONS.ALERT_RESOLVED : AUDIT_ACTIONS.ALERT_DISMISSED,
        targetType: "SecurityAlert",
        targetId: existing.id,
        metadata: {
          from: "Open",
          to: validated.status,
          note: validated.note ?? null,
          transactionId: existing.transactionId,
        },
        ipAddress,
      },
    );

    if (!resolved) {
      throw new HttpError(409, "Alert has already been resolved");
    }

    emitAlertResolved({
      alertId: resolved.id,
      branchId: resolved.branchId ?? "",
      resolutionStatus: resolved.resolutionStatus,
      byManagerId: manager.id,
      at: new Date().toISOString(),
    });

    return resolved;
  }

  private async getActiveManager(managerId: string) {
    const manager = await this.repo.findManagerById(managerId);
    if (!manager) {
      throw new HttpError(401, "Unauthorized: Manager not found");
    }
    if (!manager.isActive) {
      throw new HttpError(403, "Your account has been deactivated");
    }
    return manager;
  }

  private assertBranchAccess(manager: { role: string; branchId: string }, alertBranchId: string | null) {
    if (manager.role === "Admin") return;
    if (alertBranchId !== manager.branchId) {
      throw new HttpError(403, "Forbidden: Cannot access another branch");
    }
  }
}
