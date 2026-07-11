import prisma from "../../prisma/client.js";
import type { Prisma, TransactionType } from "../../generated/prisma/client.js";

/**
 * Transaction types that count as genuine business activity for charts.
 * Reversal_Credit / Reversal_Debit are bookkeeping corrections from rollbacks
 * and are excluded so charts reflect real customer activity.
 */
export const ACTIVITY_TYPES: TransactionType[] = [
  "Deposit",
  "Withdrawal",
  "Transfer_In",
  "Transfer_Out",
];

export class MonitoringChartsRepository {
  async findManagerById(managerId: string) {
    return prisma.manager.findUnique({
      where: { id: managerId },
      select: { id: true, branchId: true, role: true, isActive: true },
    });
  }

  private branchFilter(branchId: string | null): Prisma.TransactionWhereInput {
    return branchId ? { account: { customer: { branchId } } } : {};
  }

  /** Raw completed activity transactions in the window, for JS-side bucketing. */
  async completedTransactions(since: Date, until: Date, branchId: string | null) {
    return prisma.transaction.findMany({
      where: {
        ...this.branchFilter(branchId),
        status: "Completed",
        type: { in: ACTIVITY_TYPES },
        createdAt: { gte: since, lte: until },
      },
      select: { type: true, amount: true, createdAt: true },
    });
  }

  /** Per-type count + volume of completed activity transactions in the window. */
  async transactionMix(since: Date, until: Date, branchId: string | null) {
    return prisma.transaction.groupBy({
      by: ["type"],
      where: {
        ...this.branchFilter(branchId),
        status: "Completed",
        type: { in: ACTIVITY_TYPES },
        createdAt: { gte: since, lte: until },
      },
      _count: { _all: true },
      _sum: { amount: true },
    });
  }

  async customersRegistered(since: Date, until: Date, branchId: string | null) {
    return prisma.customer.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        createdAt: { gte: since, lte: until },
      },
      select: { createdAt: true, status: true },
    });
  }

  async customersCountBefore(before: Date, branchId: string | null) {
    return prisma.customer.count({
      where: {
        ...(branchId ? { branchId } : {}),
        createdAt: { lt: before },
      },
    });
  }

  async alertCountsByStatusSeverity(branchId: string | null, since?: Date) {
    return prisma.securityAlert.groupBy({
      by: ["resolutionStatus", "severity"],
      where: {
        ...(branchId ? { branchId } : {}),
        ...(since ? { createdAt: { gte: since } } : {}),
      },
      _count: { _all: true },
    });
  }

  /** createdAt→resolvedAt pairs of resolved/dismissed alerts, for avg resolution time. */
  async resolvedAlertDurations(branchId: string | null, since?: Date) {
    return prisma.securityAlert.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        ...(since ? { createdAt: { gte: since } } : {}),
        resolvedAt: { not: null },
      },
      select: { createdAt: true, resolvedAt: true },
    });
  }

  async tierDistribution(branchId: string | null) {
    const [tiers, counts] = await prisma.$transaction([
      prisma.accountTier.findMany({
        select: { id: true, name: true },
        orderBy: { qualifyingDepositVolume: "asc" },
      }),
      prisma.customer.groupBy({
        by: ["tierId"],
        where: branchId ? { branchId } : {},
        _count: { _all: true },
      }),
    ]);

    return { tiers, counts };
  }

  async listBranchesWithCustomerCount() {
    return prisma.branch.findMany({
      select: {
        id: true,
        name: true,
        _count: { select: { customers: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  /** Completed activity volume + count for one branch in the window. */
  async branchTransactionStats(branchId: string, since: Date, until: Date) {
    return prisma.transaction.aggregate({
      where: {
        account: { customer: { branchId } },
        status: "Completed",
        type: { in: ACTIVITY_TYPES },
        createdAt: { gte: since, lte: until },
      },
      _sum: { amount: true },
      _count: { _all: true },
    });
  }
}
