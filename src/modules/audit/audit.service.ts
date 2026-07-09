import { AuditRepository } from "./audit.repository.js";
import type { AuditEntry } from "./audit.repository.js";
import { listAuditLogsQuerySchema } from "./audit.schema.js";
import { HttpError } from "../../utils/http-error.js";
import type { Prisma } from "../../generated/prisma/client.js";

export class AuditService {
  private repo: AuditRepository;

  constructor() {
    this.repo = new AuditRepository();
  }

  /** Best-effort standalone audit write (non-transactional call sites). */
  async record(entry: AuditEntry) {
    return this.repo.create(entry);
  }

  async listAuditLogs(managerId: string, query: unknown) {
    const manager = await this.getActiveManager(managerId);
    const validated = listAuditLogsQuerySchema.parse(query);

    const where: Prisma.AuditLogWhereInput = {};

    if (validated.actionType) where.actionType = validated.actionType;
    if (validated.actorType) where.actorType = validated.actorType;
    if (validated.targetType) where.targetType = validated.targetType;
    if (validated.targetId) where.targetId = validated.targetId;
    if (validated.customerId) where.customerId = validated.customerId;
    if (validated.managerId) where.managerId = validated.managerId;

    if (validated.from || validated.to) {
      where.createdAt = {};
      if (validated.from) where.createdAt.gte = validated.from;
      if (validated.to) where.createdAt.lte = validated.to;
    }

    // Branch managers only see audit records scoped to their own branch.
    if (manager.role !== "Admin") {
      where.branchId = manager.branchId;
    }

    const { logs, total } = await this.repo.listAuditLogs(where, validated.page, validated.limit);

    return {
      data: logs,
      total,
      page: validated.page,
      limit: validated.limit,
      totalPages: Math.ceil(total / validated.limit),
    };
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
}
