import { Prisma } from "../../generated/prisma/client.js";
import { MonitoringChartsRepository, ACTIVITY_TYPES } from "./monitoring.charts.repository.js";
import {
  chartWindowQuerySchema,
  volumeTrendQuerySchema,
  alertsSummaryQuerySchema,
} from "./monitoring.charts.schema.js";
import { HttpError } from "../../utils/http-error.js";

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

interface Window {
  since: Date;
  until: Date;
}

/**
 * Aggregated chart data for the manager dashboard.
 *
 * All buckets use UTC calendar days (matching how timestamps are stored) and are
 * zero-filled server-side so the frontend never has to interpolate gaps. Money
 * values are decimal strings with two fraction digits. Branch managers get data
 * scoped to their own branch; Admins see all branches.
 */
export class MonitoringChartsService {
  private repo: MonitoringChartsRepository;

  constructor() {
    this.repo = new MonitoringChartsRepository();
  }

  // ─── 1. Transaction volume trend ───────────────────

  async transactionVolumeTrend(managerId: string, query: unknown) {
    const scope = await this.getScope(managerId);
    const validated = volumeTrendQuerySchema.parse(query);
    const window = this.resolveWindow(validated);

    const rows = await this.repo.completedTransactions(window.since, window.until, scope);

    const buckets = new Map<
      string,
      { deposits: Prisma.Decimal; withdrawals: Prisma.Decimal; transfers: Prisma.Decimal; count: number }
    >();

    for (const key of this.enumerateBuckets(window, validated.granularity)) {
      buckets.set(key, {
        deposits: new Prisma.Decimal(0),
        withdrawals: new Prisma.Decimal(0),
        transfers: new Prisma.Decimal(0),
        count: 0,
      });
    }

    for (const tx of rows) {
      const key =
        validated.granularity === "week" ? this.weekKey(tx.createdAt) : this.dayKey(tx.createdAt);
      const bucket = buckets.get(key);
      if (!bucket) continue; // outside the zero-filled range (edge of window)

      if (tx.type === "Deposit") {
        bucket.deposits = bucket.deposits.plus(tx.amount);
      } else if (tx.type === "Withdrawal") {
        bucket.withdrawals = bucket.withdrawals.plus(tx.amount);
      } else {
        // Transfer_In + Transfer_Out: an internal transfer contributes both legs,
        // so branch-scoped views capture inbound and outbound activity alike.
        bucket.transfers = bucket.transfers.plus(tx.amount);
      }
      bucket.count += 1;
    }

    return {
      granularity: validated.granularity,
      series: [...buckets.entries()].map(([date, b]) => ({
        date,
        deposits: b.deposits.toFixed(2),
        withdrawals: b.withdrawals.toFixed(2),
        transfers: b.transfers.toFixed(2),
        count: b.count,
      })),
    };
  }

  // ─── 2. Transaction mix ────────────────────────────

  async transactionMix(managerId: string, query: unknown) {
    const scope = await this.getScope(managerId);
    const validated = chartWindowQuerySchema.parse(query);
    const window = this.resolveWindow(validated);

    const grouped = await this.repo.transactionMix(window.since, window.until, scope);
    const byType = new Map(grouped.map((g) => [g.type, g]));

    return {
      items: ACTIVITY_TYPES.map((type) => {
        const row = byType.get(type);
        return {
          type,
          count: row?._count._all ?? 0,
          amount: (row?._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
        };
      }),
    };
  }

  // ─── 3. Customer growth ────────────────────────────

  async customerGrowth(managerId: string, query: unknown) {
    const scope = await this.getScope(managerId);
    const validated = chartWindowQuerySchema.parse(query);
    const window = this.resolveWindow(validated);

    const [customers, countBefore] = await Promise.all([
      this.repo.customersRegistered(window.since, window.until, scope),
      this.repo.customersCountBefore(window.since, scope),
    ]);

    const buckets = new Map<string, { registered: number; approved: number }>();
    for (const key of this.enumerateBuckets(window, "day")) {
      buckets.set(key, { registered: 0, approved: 0 });
    }

    for (const customer of customers) {
      const bucket = buckets.get(this.dayKey(customer.createdAt));
      if (!bucket) continue;
      bucket.registered += 1;
      // No approvedAt column exists, so "approved" is cohort-based: customers
      // registered that day whose status is Active (or Frozen — which implies a
      // past approval) today.
      if (customer.status === "Active" || customer.status === "Frozen") {
        bucket.approved += 1;
      }
    }

    let cumulative = countBefore;
    return {
      series: [...buckets.entries()].map(([date, b]) => {
        cumulative += b.registered;
        return { date, registered: b.registered, approved: b.approved, cumulative };
      }),
    };
  }

  // ─── 4. Security alerts summary ────────────────────

  async alertsSummary(managerId: string, query: unknown) {
    const scope = await this.getScope(managerId);
    const validated = alertsSummaryQuerySchema.parse(query);
    const since = validated.days
      ? this.startOfUtcDay(new Date(Date.now() - (validated.days - 1) * MS_PER_DAY))
      : undefined;

    const [counts, durations] = await Promise.all([
      this.repo.alertCountsByStatusSeverity(scope, since),
      this.repo.resolvedAlertDurations(scope, since),
    ]);

    const statuses = ["Open", "Resolved", "Dismissed"] as const;
    const byStatus = statuses.map((status) => {
      const high = counts.find((c) => c.resolutionStatus === status && c.severity === "High");
      const critical = counts.find(
        (c) => c.resolutionStatus === status && c.severity === "Critical",
      );
      return {
        status,
        high: high?._count._all ?? 0,
        critical: critical?._count._all ?? 0,
      };
    });

    let avgResolutionMinutes: number | null = null;
    if (durations.length > 0) {
      const totalMs = durations.reduce(
        (sum, a) => sum + (a.resolvedAt!.getTime() - a.createdAt.getTime()),
        0,
      );
      avgResolutionMinutes = Math.round(totalMs / durations.length / 60_000);
    }

    return { byStatus, avgResolutionMinutes };
  }

  // ─── 5. Tier distribution ──────────────────────────

  async tierDistribution(managerId: string) {
    const scope = await this.getScope(managerId);
    const { tiers, counts } = await this.repo.tierDistribution(scope);
    const countByTier = new Map(counts.map((c) => [c.tierId, c._count._all]));

    return {
      items: tiers.map((tier) => ({
        tierId: tier.id,
        tierName: tier.name,
        customers: countByTier.get(tier.id) ?? 0,
      })),
    };
  }

  // ─── 6. Branch comparison (Admin only) ─────────────

  async branchComparison(managerId: string, query: unknown) {
    // Route-level guard already restricts to Admin; re-check the account is live.
    await this.getScope(managerId);
    const validated = chartWindowQuerySchema.parse(query);
    const window = this.resolveWindow(validated);

    const branches = await this.repo.listBranchesWithCustomerCount();

    const stats = await Promise.all(
      branches.map((branch) =>
        this.repo.branchTransactionStats(branch.id, window.since, window.until),
      ),
    );

    const items = branches.map((branch, i) => ({
      branchId: branch.id,
      branchName: branch.name,
      volume: (stats[i]!._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
      transactions: stats[i]!._count._all,
      customers: branch._count.customers,
    }));

    // Highest-volume branches first — natural order for a horizontal bar chart.
    items.sort((a, b) => Number(b.volume) - Number(a.volume));

    return { items };
  }

  // ─── Helpers ───────────────────────────────────────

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

  /**
   * Resolve the query into a concrete [since, until] window. An explicit
   * from/to range wins over the `days` shortcut; a date-only `to` is extended
   * to the end of that UTC day so the whole day is included.
   */
  private resolveWindow(query: { days: number; from?: string; to?: string }): Window {
    let until: Date;
    if (query.to) {
      until = new Date(query.to);
      if (DATE_ONLY_RE.test(query.to)) {
        until.setUTCHours(23, 59, 59, 999);
      }
    } else {
      until = new Date();
    }

    const since = query.from
      ? new Date(query.from)
      : this.startOfUtcDay(new Date(until.getTime() - (query.days - 1) * MS_PER_DAY));

    if (since > until) {
      throw new HttpError(400, "'from' must be before 'to'");
    }

    return { since, until };
  }

  private startOfUtcDay(d: Date): Date {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  private dayKey(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  /** Bucket key for week granularity: the Monday of the UTC week. */
  private weekKey(d: Date): string {
    const monday = this.startOfUtcDay(d);
    const daysSinceMonday = (monday.getUTCDay() + 6) % 7;
    monday.setUTCDate(monday.getUTCDate() - daysSinceMonday);
    return this.dayKey(monday);
  }

  /** Every bucket key from `since` to `until` inclusive — the zero-fill skeleton. */
  private enumerateBuckets(window: Window, granularity: "day" | "week"): string[] {
    const keys: string[] = [];
    const cursor =
      granularity === "week"
        ? new Date(`${this.weekKey(window.since)}T00:00:00.000Z`)
        : this.startOfUtcDay(window.since);
    const step = granularity === "week" ? 7 : 1;

    while (cursor <= window.until) {
      keys.push(this.dayKey(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + step);
    }

    return keys;
  }
}
