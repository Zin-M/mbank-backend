import prisma from "../../prisma/client.js";
import type { Prisma, AuditActorType } from "../../generated/prisma/client.js";

export interface AuditEntry {
  actorType: AuditActorType;
  managerId?: string | null;
  customerId?: string | null;
  branchId?: string | null;
  actionType: string;
  targetType: string;
  targetId: string;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

function toCreateData(entry: AuditEntry): Prisma.AuditLogUncheckedCreateInput {
  return {
    actorType: entry.actorType,
    managerId: entry.managerId ?? null,
    customerId: entry.customerId ?? null,
    branchId: entry.branchId ?? null,
    actionType: entry.actionType,
    targetType: entry.targetType,
    targetId: entry.targetId,
    metadata: entry.metadata,
    ipAddress: entry.ipAddress ?? null,
  };
}

/**
 * Insert an audit row using a caller-provided transaction client, so the audit
 * write commits atomically with the action it records. Never updates or deletes —
 * audit rows are append-only (immutable).
 */
export async function writeAuditLog(tx: Prisma.TransactionClient, entry: AuditEntry) {
  return tx.auditLog.create({ data: toCreateData(entry) });
}

export class AuditRepository {
  /** Standalone (non-transactional) audit insert for best-effort call sites. */
  async create(entry: AuditEntry) {
    return prisma.auditLog.create({ data: toCreateData(entry) });
  }

  async findManagerById(managerId: string) {
    return prisma.manager.findUnique({
      where: { id: managerId },
      select: { id: true, branchId: true, role: true, isActive: true },
    });
  }

  async listAuditLogs(where: Prisma.AuditLogWhereInput, page: number, limit: number) {
    const skip = (page - 1) * limit;

    const [logs, total] = await prisma.$transaction([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return { logs, total };
  }
}
