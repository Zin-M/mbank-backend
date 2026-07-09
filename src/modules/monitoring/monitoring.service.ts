import { MonitoringRepository } from "./monitoring.repository.js";
import { HttpError } from "../../utils/http-error.js";
import { connectedManagerCount } from "../../realtime/monitor.js";

const SERVER_STARTED_AT = Date.now();

export class MonitoringService {
  private repo: MonitoringRepository;

  constructor() {
    this.repo = new MonitoringRepository();
  }

  async getStats(managerId: string) {
    const scope = await this.getScope(managerId);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [customerCounts, accountCounts, txStats] = await Promise.all([
      this.repo.customerCountsByStatus(scope),
      this.repo.accountCounts(scope),
      this.repo.transactionStatsSince(startOfToday, scope),
    ]);

    const customersByStatus: Record<string, number> = {};
    let totalCustomers = 0;
    for (const row of customerCounts) {
      customersByStatus[row.status] = row._count._all;
      totalCustomers += row._count._all;
    }

    const txByStatus: Record<string, number> = {};
    let totalTxToday = 0;
    for (const row of txStats.byStatus) {
      txByStatus[row.status] = row._count._all;
      totalTxToday += row._count._all;
    }

    return {
      scope: scope ? "branch" : "global",
      customers: {
        total: totalCustomers,
        pendingApproval: customersByStatus["Pending_Approval"] ?? 0,
        active: customersByStatus["Active"] ?? 0,
        byStatus: customersByStatus,
      },
      accounts: {
        total: accountCounts.total,
        frozen: accountCounts.frozen,
      },
      transactionsToday: {
        total: totalTxToday,
        byStatus: txByStatus,
        completedCount: txStats.completedCount,
        completedVolume: txStats.completedVolume.toString(),
        rolledBack: txByStatus["RolledBack"] ?? 0,
      },
    };
  }

  async getRecentTransactions(managerId: string, limit: number) {
    const scope = await this.getScope(managerId);
    const capped = Math.min(Math.max(limit, 1), 100);
    const rows = await this.repo.recentTransactions(capped, scope);

    return rows.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount.toString(),
      status: t.status,
      accountNumber: t.account.accountNumber,
      customerName: t.account.customer.fullName,
      branchId: t.account.customer.branchId,
      createdAt: t.createdAt.toISOString(),
    }));
  }

  async getHealth(managerId: string) {
    // Ensures the caller is a valid, active manager before exposing health details.
    await this.getScope(managerId);
    const maintenanceMode = await this.repo.getMaintenanceMode();

    return {
      status: maintenanceMode ? "maintenance" : "operational",
      maintenanceMode,
      connectedManagers: connectedManagerCount(),
      uptimeSeconds: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
      serverTime: new Date().toISOString(),
    };
  }

  /** Returns the branchId to scope by, or null for Admins (global visibility). */
  private async getScope(managerId: string): Promise<string | null> {
    const manager = await this.repo.findManagerById(managerId);
    if (!manager) {
      throw new HttpError(401, "Unauthorized: Manager not found");
    }
    if (!manager.isActive) {
      throw new HttpError(403, "Your account has been deactivated");
    }
    return manager.role === "Admin" ? null : manager.branchId;
  }
}
