import { ReportsRepository, signedAmount } from "./reports.repository.js";
import {
  statementQuerySchema,
  auditReportQuerySchema,
  kycPendingQuerySchema,
  alertReportQuerySchema,
  tierUpgradeReportQuerySchema,
} from "./reports.schema.js";
import { HttpError } from "../../utils/http-error.js";
import { toCsv, type CsvColumn } from "./reports.csv.js";
import { Prisma } from "../../generated/prisma/client.js";

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const DEFAULT_STATEMENT_DAYS = 30;

/** A rendered report: JSON body, its CSV twin, and a base name for the download. */
export interface ReportPayload<T> {
  filenameBase: string;
  data: T;
  csv: string;
}

/** Safely read a string field out of an audit log's JSON metadata blob. */
function metaField(metadata: Prisma.JsonValue | null | undefined, key: string): string {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const value = (metadata as Record<string, unknown>)[key];
    return value === null || value === undefined ? "" : String(value);
  }
  return "";
}

export class ReportsService {
  private repo: ReportsRepository;

  constructor() {
    this.repo = new ReportsRepository();
  }

  // ─── Customer: monthly e-statement ─────────────────

  async getStatement(customerId: string, query: unknown): Promise<ReportPayload<unknown>> {
    const validated = statementQuerySchema.parse(query);
    const { from, to } = this.statementRange(validated.from, validated.to);

    const account = await this.repo.findAccountByCustomerId(customerId);
    if (!account) {
      throw new HttpError(404, "No account found for this customer");
    }

    const [transactions, effectAfterTo, effectFromInclusive] = await Promise.all([
      this.repo.listTransactionsInRange(account.id, from, to),
      this.repo.signedBalanceEffect(account.id, { gt: to }),
      this.repo.signedBalanceEffect(account.id, { gte: from }),
    ]);

    // Roll the live balance backwards past out-of-window activity to reconstruct
    // the balances as they stood at the period's open and close.
    const closingBalance = account.balance.minus(effectAfterTo);
    const openingBalance = account.balance.minus(effectFromInclusive);

    const totals = {
      deposits: new Prisma.Decimal(0),
      withdrawals: new Prisma.Decimal(0),
      transfersIn: new Prisma.Decimal(0),
      transfersOut: new Prisma.Decimal(0),
    };

    let running = openingBalance;
    const lines = transactions.map((t) => {
      const isCompleted = t.status === "Completed";
      const signed = isCompleted ? signedAmount(t.type, t.amount) : new Prisma.Decimal(0);
      running = running.plus(signed);

      if (isCompleted) {
        if (t.type === "Deposit") totals.deposits = totals.deposits.plus(t.amount);
        else if (t.type === "Withdrawal") totals.withdrawals = totals.withdrawals.plus(t.amount);
        else if (t.type === "Transfer_In") totals.transfersIn = totals.transfersIn.plus(t.amount);
        else if (t.type === "Transfer_Out") totals.transfersOut = totals.transfersOut.plus(t.amount);
      }

      return {
        id: t.id,
        date: t.createdAt.toISOString(),
        type: t.type,
        status: t.status,
        amount: t.amount.toFixed(2),
        signedAmount: signed.toFixed(2),
        balanceAfter: running.toFixed(2),
      };
    });

    const data = {
      account: {
        accountNumber: account.accountNumber,
        holder: account.customer.fullName,
        email: account.customer.email,
      },
      period: { from: from.toISOString(), to: to.toISOString() },
      openingBalance: openingBalance.toFixed(2),
      closingBalance: closingBalance.toFixed(2),
      transactionCount: transactions.length,
      totals: {
        deposits: totals.deposits.toFixed(2),
        withdrawals: totals.withdrawals.toFixed(2),
        transfersIn: totals.transfersIn.toFixed(2),
        transfersOut: totals.transfersOut.toFixed(2),
      },
      transactions: lines,
    };

    // The CSV ledger brackets the transactions with opening/closing balance rows,
    // mirroring a printed bank statement.
    type LedgerRow = { date: string; type: string; status: string; amount: string; balance: string };
    const ledger: LedgerRow[] = [
      { date: from.toISOString(), type: "OPENING_BALANCE", status: "", amount: "", balance: openingBalance.toFixed(2) },
      ...lines.map((l) => ({
        date: l.date,
        type: l.type,
        status: l.status,
        amount: l.signedAmount,
        balance: l.balanceAfter,
      })),
      { date: to.toISOString(), type: "CLOSING_BALANCE", status: "", amount: "", balance: closingBalance.toFixed(2) },
    ];
    const columns: CsvColumn<LedgerRow>[] = [
      { header: "Date", value: (r) => r.date },
      { header: "Type", value: (r) => r.type },
      { header: "Status", value: (r) => r.status },
      { header: "Amount", value: (r) => r.amount },
      { header: "Balance", value: (r) => r.balance },
    ];

    return {
      filenameBase: `statement_${account.accountNumber}_${this.dateStamp(from)}_${this.dateStamp(to)}`,
      data,
      csv: toCsv(columns, ledger),
    };
  }

  // ─── Manager: audit & compliance export ────────────

  async exportAuditLogs(managerId: string, query: unknown): Promise<ReportPayload<unknown>> {
    const manager = await this.getActiveManager(managerId);
    const validated = auditReportQuerySchema.parse(query);

    const where: Prisma.AuditLogWhereInput = {};
    if (validated.actionType) where.actionType = validated.actionType;
    if (validated.actorType) where.actorType = validated.actorType;
    const range = this.rangeFilter(validated.from, validated.to);
    if (range) where.createdAt = range;
    if (manager.role !== "Admin") where.branchId = manager.branchId;

    const logs = await this.repo.listAuditLogsForExport(where);

    const records = logs.map((log) => ({
      logId: log.id,
      timestamp: log.createdAt.toISOString(),
      actorType: log.actorType,
      managerId: log.managerId,
      managerName: log.manager?.fullName ?? null,
      managerEmail: log.manager?.email ?? null,
      customerId: log.customerId,
      actionType: log.actionType,
      targetType: log.targetType,
      targetId: log.targetId,
      branchId: log.branchId,
      ipAddress: log.ipAddress,
      metadata: log.metadata ?? null,
    }));

    const data = {
      generatedAt: new Date().toISOString(),
      scope: manager.role === "Admin" ? "all-branches" : `branch:${manager.branchId}`,
      filters: {
        from: validated.from?.toISOString() ?? null,
        to: validated.to?.toISOString() ?? null,
        actionType: validated.actionType ?? null,
        actorType: validated.actorType ?? null,
      },
      count: records.length,
      records,
    };

    const columns: CsvColumn<(typeof records)[number]>[] = [
      { header: "Log ID", value: (r) => r.logId },
      { header: "Timestamp", value: (r) => r.timestamp },
      { header: "Actor Type", value: (r) => r.actorType },
      { header: "Manager ID", value: (r) => r.managerId },
      { header: "Manager Name", value: (r) => r.managerName },
      { header: "Manager Email", value: (r) => r.managerEmail },
      { header: "Customer ID", value: (r) => r.customerId },
      { header: "Action", value: (r) => r.actionType },
      { header: "Target Type", value: (r) => r.targetType },
      { header: "Target ID", value: (r) => r.targetId },
      { header: "Branch ID", value: (r) => r.branchId },
      { header: "IP Address", value: (r) => r.ipAddress },
      { header: "Metadata", value: (r) => r.metadata },
    ];

    return { filenameBase: `audit_logs_${this.dateStamp(new Date())}`, data, csv: toCsv(columns, records) };
  }

  // ─── Manager: KYC/AML pending queue ────────────────

  async getKycPendingQueue(managerId: string, query: unknown): Promise<ReportPayload<unknown>> {
    const manager = await this.getActiveManager(managerId);
    const validated = kycPendingQuerySchema.parse(query);

    const where: Prisma.CustomerWhereInput = {};
    if (manager.role !== "Admin") {
      where.branchId = manager.branchId;
    } else if (validated.branchId) {
      where.branchId = validated.branchId;
    }

    const [customers, byBranchCounts] = await Promise.all([
      this.repo.listPendingCustomers(where),
      this.repo.countPendingByBranch(where),
    ]);

    const branchNames = await this.repo.getBranchNames(byBranchCounts.map((b) => b.branchId));
    const byBranch = byBranchCounts.map((b) => ({
      branchId: b.branchId,
      branchName: branchNames.get(b.branchId) ?? null,
      pending: b._count._all,
    }));
    const totalPending = byBranch.reduce((sum, b) => sum + b.pending, 0);

    const queue = customers.map((c) => ({
      customerId: c.id,
      fullName: c.fullName,
      email: c.email,
      branchId: c.branch.id,
      branchName: c.branch.name,
      tier: c.tier.name,
      registeredAt: c.createdAt.toISOString(),
      waitingDays: Math.floor((Date.now() - c.createdAt.getTime()) / MS_PER_DAY),
    }));

    const data = {
      generatedAt: new Date().toISOString(),
      scope: manager.role === "Admin" ? "all-branches" : `branch:${manager.branchId}`,
      totalPending,
      byBranch,
      customers: queue,
    };

    const columns: CsvColumn<(typeof queue)[number]>[] = [
      { header: "Customer ID", value: (r) => r.customerId },
      { header: "Full Name", value: (r) => r.fullName },
      { header: "Email", value: (r) => r.email },
      { header: "Branch", value: (r) => r.branchName },
      { header: "Tier", value: (r) => r.tier },
      { header: "Registered At", value: (r) => r.registeredAt },
      { header: "Waiting Days", value: (r) => r.waitingDays },
    ];

    return { filenameBase: `kyc_pending_${this.dateStamp(new Date())}`, data, csv: toCsv(columns, queue) };
  }

  // ─── Manager: security alert summary ───────────────

  async getAlertSummary(managerId: string, query: unknown): Promise<ReportPayload<unknown>> {
    const manager = await this.getActiveManager(managerId);
    const validated = alertReportQuerySchema.parse(query);

    const alertWhere: Prisma.SecurityAlertWhereInput = {};
    const auditWhere: Prisma.AuditLogWhereInput = {};
    const range = this.rangeFilter(validated.from, validated.to);
    if (range) {
      alertWhere.createdAt = range;
      auditWhere.createdAt = range;
    }
    if (manager.role !== "Admin") {
      alertWhere.branchId = manager.branchId;
      auditWhere.branchId = manager.branchId;
    }

    const [alerts, groups, frozenAccounts] = await Promise.all([
      this.repo.listAlertsForExport(alertWhere),
      this.repo.summarizeAlerts(alertWhere),
      this.repo.countFrozenAccounts(auditWhere),
    ]);

    let totalAlerts = 0;
    let highValueBlocked = 0;
    let suspiciousActivity = 0;
    const bySeverity: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    for (const g of groups) {
      const n = g._count._all;
      totalAlerts += n;
      if (g.alertType === "High_Value_Transaction") highValueBlocked += n;
      if (g.alertType === "Suspicious_Activity") suspiciousActivity += n;
      bySeverity[g.severity] = (bySeverity[g.severity] ?? 0) + n;
      byStatus[g.resolutionStatus] = (byStatus[g.resolutionStatus] ?? 0) + n;
    }

    const rows = alerts.map((a) => ({
      alertId: a.id,
      timestamp: a.createdAt.toISOString(),
      alertType: a.alertType,
      severity: a.severity,
      reason: a.reason,
      status: a.resolutionStatus,
      resolvedAt: a.resolvedAt?.toISOString() ?? null,
      resolvedBy: a.resolver?.fullName ?? null,
      customerId: a.customer?.id ?? null,
      customerName: a.customer?.fullName ?? null,
      transactionId: a.transaction?.id ?? null,
      transactionAmount: a.transaction?.amount.toFixed(2) ?? null,
    }));

    const data = {
      generatedAt: new Date().toISOString(),
      scope: manager.role === "Admin" ? "all-branches" : `branch:${manager.branchId}`,
      period: {
        from: validated.from?.toISOString() ?? null,
        to: validated.to?.toISOString() ?? null,
      },
      totals: { totalAlerts, highValueBlocked, suspiciousActivity, frozenAccounts },
      breakdown: { bySeverity, byStatus },
      // Failed step-up authentication attempts are not persisted by the current
      // schema, so they are omitted rather than reported as zero.
      notes: "Step-up authentication failures are not currently tracked and are excluded from this summary.",
      alerts: rows,
    };

    const columns: CsvColumn<(typeof rows)[number]>[] = [
      { header: "Alert ID", value: (r) => r.alertId },
      { header: "Timestamp", value: (r) => r.timestamp },
      { header: "Type", value: (r) => r.alertType },
      { header: "Severity", value: (r) => r.severity },
      { header: "Reason", value: (r) => r.reason },
      { header: "Status", value: (r) => r.status },
      { header: "Resolved At", value: (r) => r.resolvedAt },
      { header: "Resolved By", value: (r) => r.resolvedBy },
      { header: "Customer ID", value: (r) => r.customerId },
      { header: "Customer Name", value: (r) => r.customerName },
      { header: "Transaction ID", value: (r) => r.transactionId },
      { header: "Transaction Amount", value: (r) => r.transactionAmount },
    ];

    return { filenameBase: `alert_summary_${this.dateStamp(new Date())}`, data, csv: toCsv(columns, rows) };
  }

  // ─── Manager: automated tier-upgrade summary ───────

  async getTierUpgradeSummary(managerId: string, query: unknown): Promise<ReportPayload<unknown>> {
    const manager = await this.getActiveManager(managerId);
    const validated = tierUpgradeReportQuerySchema.parse(query);

    const where: Prisma.AuditLogWhereInput = {};
    const range = this.rangeFilter(validated.from, validated.to);
    if (range) where.createdAt = range;
    if (manager.role !== "Admin") where.branchId = manager.branchId;

    const logs = await this.repo.listSystemTierUpgrades(where);

    const upgrades = logs.map((log) => ({
      customerId: log.targetId,
      branchId: log.branchId,
      fromTier: metaField(log.metadata, "fromTierName"),
      toTier: metaField(log.metadata, "toTierName"),
      depositVolume: metaField(log.metadata, "depositVolume"),
      transactionCount: metaField(log.metadata, "transactionCount"),
      accountAgeDays: metaField(log.metadata, "accountAgeDays"),
      upgradedAt: log.createdAt.toISOString(),
    }));

    const data = {
      generatedAt: new Date().toISOString(),
      scope: manager.role === "Admin" ? "all-branches" : `branch:${manager.branchId}`,
      period: {
        from: validated.from?.toISOString() ?? null,
        to: validated.to?.toISOString() ?? null,
      },
      totalUpgrades: upgrades.length,
      upgrades,
    };

    const columns: CsvColumn<(typeof upgrades)[number]>[] = [
      { header: "Customer ID", value: (r) => r.customerId },
      { header: "Branch ID", value: (r) => r.branchId },
      { header: "From Tier", value: (r) => r.fromTier },
      { header: "To Tier", value: (r) => r.toTier },
      { header: "Deposit Volume", value: (r) => r.depositVolume },
      { header: "Transaction Count", value: (r) => r.transactionCount },
      { header: "Account Age (days)", value: (r) => r.accountAgeDays },
      { header: "Upgraded At", value: (r) => r.upgradedAt },
    ];

    return { filenameBase: `tier_upgrades_${this.dateStamp(new Date())}`, data, csv: toCsv(columns, upgrades) };
  }

  // ─── Helpers ───────────────────────────────────────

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

  private statementRange(from?: Date, to?: Date): { from: Date; to: Date } {
    const end = to ?? new Date();
    const start = from ?? new Date(end.getTime() - DEFAULT_STATEMENT_DAYS * MS_PER_DAY);
    return { from: start, to: end };
  }

  private rangeFilter(from?: Date, to?: Date): Prisma.DateTimeFilter | undefined {
    if (!from && !to) return undefined;
    const filter: Prisma.DateTimeFilter = {};
    if (from) filter.gte = from;
    if (to) filter.lte = to;
    return filter;
  }

  private dateStamp(date: Date): string {
    return date.toISOString().slice(0, 10);
  }
}
