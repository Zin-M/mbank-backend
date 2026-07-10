import prisma from "../../prisma/client.js";
import { Prisma, type TransactionType } from "../../generated/prisma/client.js";
import { AUDIT_ACTIONS } from "../audit/audit.constants.js";

/** Hard cap on rows pulled into a single export, guarding against runaway files. */
export const EXPORT_ROW_LIMIT = 10000;

/**
 * Sign each completed transaction type applies to the owning account's balance.
 * Credits add, debits subtract; only `Completed` rows ever move the balance, so a
 * rolled-back original (status `RolledBack`) drops out while its reversal legs stay.
 */
const BALANCE_SIGN: Record<TransactionType, 1 | -1> = {
  Deposit: 1,
  Transfer_In: 1,
  Reversal_Credit: 1,
  Withdrawal: -1,
  Transfer_Out: -1,
  Reversal_Debit: -1,
};

/** Signed effect a completed transaction has on its account balance. */
export function signedAmount(type: TransactionType, amount: Prisma.Decimal): Prisma.Decimal {
  return amount.mul(BALANCE_SIGN[type]);
}

export class ReportsRepository {
  async findManagerById(managerId: string) {
    return prisma.manager.findUnique({
      where: { id: managerId },
      select: { id: true, branchId: true, role: true, isActive: true },
    });
  }

  // ─── Customer statement ────────────────────────────

  async findAccountByCustomerId(customerId: string) {
    return prisma.account.findFirst({
      where: { customerId },
      select: {
        id: true,
        accountNumber: true,
        balance: true,
        customer: { select: { fullName: true, email: true } },
      },
    });
  }

  /** Every transaction on an account within [from, to], oldest first. */
  async listTransactionsInRange(accountId: string, from: Date, to: Date) {
    return prisma.transaction.findMany({
      where: { accountId, createdAt: { gte: from, lte: to } },
      orderBy: { createdAt: "asc" },
      select: { id: true, type: true, amount: true, status: true, referenceId: true, createdAt: true },
    });
  }

  /**
   * Net signed balance effect of all completed transactions matching `createdAt`.
   * Used to roll the current balance backwards to a historical opening/closing point.
   */
  async signedBalanceEffect(
    accountId: string,
    createdAt: Prisma.DateTimeFilter,
  ): Promise<Prisma.Decimal> {
    const grouped = await prisma.transaction.groupBy({
      by: ["type"],
      where: { accountId, status: "Completed", createdAt },
      _sum: { amount: true },
    });

    return grouped.reduce(
      (total, g) => total.plus(signedAmount(g.type, g._sum.amount ?? new Prisma.Decimal(0))),
      new Prisma.Decimal(0),
    );
  }

  // ─── Audit & compliance export ─────────────────────

  async listAuditLogsForExport(where: Prisma.AuditLogWhereInput) {
    return prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: EXPORT_ROW_LIMIT,
      select: {
        id: true,
        actorType: true,
        actionType: true,
        targetType: true,
        targetId: true,
        branchId: true,
        ipAddress: true,
        metadata: true,
        createdAt: true,
        managerId: true,
        customerId: true,
        manager: { select: { fullName: true, email: true } },
      },
    });
  }

  // ─── KYC/AML pending queue ─────────────────────────

  async listPendingCustomers(where: Prisma.CustomerWhereInput) {
    return prisma.customer.findMany({
      where: { ...where, status: "Pending_Approval" },
      orderBy: { createdAt: "asc" },
      take: EXPORT_ROW_LIMIT,
      select: {
        id: true,
        fullName: true,
        email: true,
        createdAt: true,
        branch: { select: { id: true, name: true } },
        tier: { select: { name: true } },
      },
    });
  }

  async countPendingByBranch(where: Prisma.CustomerWhereInput) {
    return prisma.customer.groupBy({
      by: ["branchId"],
      where: { ...where, status: "Pending_Approval" },
      _count: { _all: true },
    });
  }

  /** Resolve a set of branch ids to a `branchId → name` lookup. */
  async getBranchNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const branches = await prisma.branch.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(branches.map((b) => [b.id, b.name]));
  }

  // ─── Security alert summary ────────────────────────

  async listAlertsForExport(where: Prisma.SecurityAlertWhereInput) {
    return prisma.securityAlert.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: EXPORT_ROW_LIMIT,
      select: {
        id: true,
        alertType: true,
        severity: true,
        reason: true,
        resolutionStatus: true,
        resolvedAt: true,
        createdAt: true,
        branchId: true,
        customer: { select: { id: true, fullName: true, email: true } },
        transaction: { select: { id: true, type: true, amount: true, status: true } },
        resolver: { select: { fullName: true } },
      },
    });
  }

  async summarizeAlerts(where: Prisma.SecurityAlertWhereInput) {
    return prisma.securityAlert.groupBy({
      by: ["alertType", "severity", "resolutionStatus"],
      where,
      _count: { _all: true },
    });
  }

  /** Count of account-freeze actions in range (sourced from the audit trail). */
  async countFrozenAccounts(where: Prisma.AuditLogWhereInput) {
    return prisma.auditLog.count({
      where: { ...where, actionType: AUDIT_ACTIONS.ACCOUNT_FROZEN },
    });
  }

  // ─── Automated tier-upgrade summary ────────────────

  /** SYSTEM-actor tier changes written by the nightly tier-evaluation batch. */
  async listSystemTierUpgrades(where: Prisma.AuditLogWhereInput) {
    return prisma.auditLog.findMany({
      where: {
        ...where,
        actionType: AUDIT_ACTIONS.CUSTOMER_TIER_CHANGED,
        actorType: "System",
      },
      orderBy: { createdAt: "desc" },
      take: EXPORT_ROW_LIMIT,
      select: {
        id: true,
        targetId: true,
        branchId: true,
        metadata: true,
        createdAt: true,
      },
    });
  }
}
