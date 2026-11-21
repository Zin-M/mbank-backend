import prisma from "../../prisma/client.js";
import type { Prisma, AlertType, AlertSeverity } from "../../generated/prisma/client.js";
import { writeAuditLog, type AuditEntry } from "../audit/audit.repository.js";

export interface CreateAlertInput {
  transactionId: string;
  customerId: string;
  branchId: string;
  alertType: AlertType;
  severity: AlertSeverity;
  reason: string;
}

export class AlertRepository {
  private readonly alertSelect = {
    id: true,
    transactionId: true,
    customerId: true,
    branchId: true,
    alertType: true,
    severity: true,
    reason: true,
    resolutionStatus: true,
    resolvedBy: true,
    resolutionNote: true,
    resolvedAt: true,
    createdAt: true,
    resolver: { select: { id: true, fullName: true } },
    transaction: { select: { id: true, type: true, amount: true, status: true } },
    customer: { select: { id: true, fullName: true, email: true } },
  } as const;

  async create(input: CreateAlertInput) {
    return prisma.securityAlert.create({
      data: {
        transactionId: input.transactionId,
        customerId: input.customerId,
        branchId: input.branchId,
        alertType: input.alertType,
        severity: input.severity,
        reason: input.reason,
      },
      select: this.alertSelect,
    });
  }

  async findManagerById(managerId: string) {
    return prisma.manager.findUnique({
      where: { id: managerId },
      select: { id: true, branchId: true, role: true, isActive: true },
    });
  }

  async findById(alertId: string) {
    return prisma.securityAlert.findUnique({
      where: { id: alertId },
      select: this.alertSelect,
    });
  }

  async list(where: Prisma.SecurityAlertWhereInput, page: number, limit: number) {
    const skip = (page - 1) * limit;

    const [alerts, total] = await prisma.$transaction([
      prisma.securityAlert.findMany({
        where,
        select: this.alertSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.securityAlert.count({ where }),
    ]);

    return { alerts, total };
  }

  /**
   * Resolve an Open alert atomically, guarding on the current status so two
   * managers cannot both claim the same alert.
   */
  async resolve(
    alertId: string,
    data: { resolutionStatus: "Resolved" | "Dismissed"; resolvedBy: string; resolutionNote?: string | null },
    audit?: AuditEntry,
  ) {
    // The status-guarded update and its audit row commit together: an alert can't be
    // closed without a trail, and a failed audit insert leaves the alert Open.
    const claimed = await prisma.$transaction(async (tx) => {
      const result = await tx.securityAlert.updateMany({
        where: { id: alertId, resolutionStatus: "Open" },
        data: {
          resolutionStatus: data.resolutionStatus,
          resolvedBy: data.resolvedBy,
          resolutionNote: data.resolutionNote ?? null,
          resolvedAt: new Date(),
        },
      });
      if (result.count === 0) return false;
      if (audit) await writeAuditLog(tx, audit);
      return true;
    });

    if (!claimed) return null;
    return this.findById(alertId);
  }
}
