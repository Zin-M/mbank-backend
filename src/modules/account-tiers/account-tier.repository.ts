import prisma from "../../prisma/client.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { writeAuditLog } from "../audit/audit.repository.js";
import type { AuditEntry } from "../audit/audit.repository.js";

export class AccountTierRepository {
  private readonly tierSelect = {
    id: true,
    name: true,
    maxDailyAmount: true,
    maxDailyCount: true,
    requiresStepUpAuth: true,
    qualifyingDepositVolume: true,
    qualifyingAccountDays: true,
    qualifyingTxCount: true,
    _count: {
      select: {
        customers: true,
      },
    },
  } as const;

  async findManagerById(managerId: string) {
    return prisma.manager.findUnique({
      where: { id: managerId },
      select: {
        id: true,
        branchId: true,
        role: true,
        isActive: true,
      },
    });
  }

  async listTiers(where: Prisma.AccountTierWhereInput, page: number, limit: number) {
    const skip = (page - 1) * limit;

    const [tiers, total] = await prisma.$transaction([
      prisma.accountTier.findMany({
        where,
        select: this.tierSelect,
        orderBy: { qualifyingDepositVolume: "asc" },
        skip,
        take: limit,
      }),
      prisma.accountTier.count({ where }),
    ]);

    return { tiers, total };
  }

  async findTierById(tierId: string) {
    return prisma.accountTier.findUnique({
      where: { id: tierId },
      select: this.tierSelect,
    });
  }

  async findTierByName(name: string) {
    return prisma.accountTier.findFirst({
      where: {
        name: {
          equals: name,
          mode: "insensitive",
        },
      },
      select: { id: true },
    });
  }

  async createTier(data: Prisma.AccountTierUncheckedCreateInput, audit: AuditEntry) {
    return prisma.$transaction(async (tx) => {
      const created = await tx.accountTier.create({
        data,
        select: this.tierSelect,
      });
      await writeAuditLog(tx, { ...audit, targetId: created.id });
      return created;
    });
  }

  async updateTier(
    tierId: string,
    data: Prisma.AccountTierUncheckedUpdateInput,
    audit: AuditEntry,
  ) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.accountTier.update({
        where: { id: tierId },
        data,
        select: this.tierSelect,
      });
      await writeAuditLog(tx, audit);
      return updated;
    });
  }

  async deleteTier(tierId: string, audit: AuditEntry) {
    return prisma.$transaction(async (tx) => {
      // targetId is a plain TEXT column (no FK), so the deleted tier's id
      // survives in the audit trail regardless of ordering.
      await writeAuditLog(tx, audit);
      return tx.accountTier.delete({
        where: { id: tierId },
        select: this.tierSelect,
      });
    });
  }
}
