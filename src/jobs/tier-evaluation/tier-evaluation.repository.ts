import prisma from "../../prisma/client.js";
import { TransactionType } from "../../generated/prisma/client.js";
import { writeAuditLog } from "../../modules/audit/audit.repository.js";
import { AUDIT_ACTIONS } from "../../modules/audit/audit.constants.js";

/** Transaction types that count as genuine account activity (reversals excluded). */
const ACTIVITY_TYPES: TransactionType[] = [
  TransactionType.Deposit,
  TransactionType.Withdrawal,
  TransactionType.Transfer_Out,
  TransactionType.Transfer_In,
];

export interface UpgradeAuditMeta {
  fromTierId: string;
  fromTierName: string;
  toTierId: string;
  toTierName: string;
  depositVolume: string;
  transactionCount: number;
  accountAgeDays: number;
}

export class TierEvaluationRepository {
  /** All account tiers (small reference table). */
  async listTiers() {
    return prisma.accountTier.findMany();
  }

  /** Active customers eligible for evaluation. */
  async listActiveCustomers() {
    return prisma.customer.findMany({
      where: { status: "Active" },
      select: {
        id: true,
        tierId: true,
        branchId: true,
        createdAt: true,
        email: true,
        fullName: true,
      },
    });
  }

  /** Accounts belonging to active customers, for mapping transaction aggregates. */
  async listActiveAccounts() {
    return prisma.account.findMany({
      where: { customer: { status: "Active" } },
      select: { id: true, customerId: true },
    });
  }

  /** Sum of completed deposits per account. */
  async depositVolumeByAccount(accountIds: string[]) {
    if (accountIds.length === 0) return [];
    return prisma.transaction.groupBy({
      by: ["accountId"],
      where: {
        accountId: { in: accountIds },
        type: "Deposit",
        status: "Completed",
      },
      _sum: { amount: true },
    });
  }

  /** Count of completed activity transactions per account. */
  async transactionCountByAccount(accountIds: string[]) {
    if (accountIds.length === 0) return [];
    return prisma.transaction.groupBy({
      by: ["accountId"],
      where: {
        accountId: { in: accountIds },
        status: "Completed",
        type: { in: ACTIVITY_TYPES },
      },
      _count: { _all: true },
    });
  }

  /**
   * Apply a tier upgrade and record a SYSTEM audit entry in one transaction, so the
   * change and its immutable audit trail commit together. The status guard on the
   * current tier makes a concurrent manual override safe: if a manager changed the
   * tier between evaluation and write, this no-ops (returns false) instead of
   * clobbering their decision.
   */
  async applyUpgrade(
    customerId: string,
    fromTierId: string,
    toTierId: string,
    branchId: string,
    meta: UpgradeAuditMeta,
  ): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const claimed = await tx.customer.updateMany({
        where: { id: customerId, tierId: fromTierId },
        data: { tierId: toTierId },
      });

      if (claimed.count === 0) {
        return false;
      }

      await writeAuditLog(tx, {
        actorType: "System",
        managerId: null,
        customerId,
        branchId,
        actionType: AUDIT_ACTIONS.CUSTOMER_TIER_CHANGED,
        targetType: "Customer",
        targetId: customerId,
        metadata: { ...meta, trigger: "AUTOMATED_TIER_EVALUATION" },
      });

      return true;
    });
  }
}
