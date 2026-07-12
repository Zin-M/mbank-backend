import { Prisma } from "../../generated/prisma/client.js";
import { TierEvaluationRepository } from "./tier-evaluation.repository.js";
import { sendTierChangeEmail } from "../../utils/email.js";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export interface TierUpgrade {
  customerId: string;
  fromTier: string;
  toTier: string;
  depositVolume: string;
  transactionCount: number;
  accountAgeDays: number;
}

export interface TierEvaluationSummary {
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  tiersConsidered: number;
  customersEvaluated: number;
  upgraded: number;
  skippedConcurrentChange: number;
  upgrades: TierUpgrade[];
}

type RankedTier = {
  id: string;
  name: string;
  rank: number;
  qualifyingDepositVolume: Prisma.Decimal;
  qualifyingAccountDays: number;
  qualifyingTxCount: number;
};

export class TierEvaluationService {
  private repo: TierEvaluationRepository;

  constructor() {
    this.repo = new TierEvaluationRepository();
  }

  /**
   * Evaluate every active customer against the tier qualifying thresholds and
   * upgrade those who now qualify for a higher tier. Upgrade-only: a customer is
   * never automatically downgraded (that stays a manual manager decision). Every
   * upgrade is written with a SYSTEM-actor audit entry.
   */
  async run(): Promise<TierEvaluationSummary> {
    const start = Date.now();

    const [tiers, customers, accounts] = await Promise.all([
      this.repo.listTiers(),
      this.repo.listActiveCustomers(),
      this.repo.listActiveAccounts(),
    ]);

    const ranked = this.rankTiers(tiers);
    const rankById = new Map(ranked.map((t) => [t.id, t]));

    const accountIds = accounts.map((a) => a.id);
    const [deposits, counts] = await Promise.all([
      this.repo.depositVolumeByAccount(accountIds),
      this.repo.transactionCountByAccount(accountIds),
    ]);

    // Fold per-account aggregates up to the owning customer.
    const depositByAccount = new Map(
      deposits.map((d) => [d.accountId, d._sum.amount ?? new Prisma.Decimal(0)]),
    );
    const countByAccount = new Map(counts.map((c) => [c.accountId, c._count._all]));

    const volumeByCustomer = new Map<string, Prisma.Decimal>();
    const txCountByCustomer = new Map<string, number>();
    for (const account of accounts) {
      const vol = depositByAccount.get(account.id) ?? new Prisma.Decimal(0);
      const cnt = countByAccount.get(account.id) ?? 0;
      volumeByCustomer.set(
        account.customerId,
        (volumeByCustomer.get(account.customerId) ?? new Prisma.Decimal(0)).plus(vol),
      );
      txCountByCustomer.set(account.customerId, (txCountByCustomer.get(account.customerId) ?? 0) + cnt);
    }

    const now = Date.now();
    let upgraded = 0;
    let skippedConcurrentChange = 0;
    const upgrades: TierUpgrade[] = [];

    for (const customer of customers) {
      const current = rankById.get(customer.tierId);
      const depositVolume = volumeByCustomer.get(customer.id) ?? new Prisma.Decimal(0);
      const transactionCount = txCountByCustomer.get(customer.id) ?? 0;
      const accountAgeDays = Math.floor((now - customer.createdAt.getTime()) / MS_PER_DAY);

      const target = this.bestEligibleTier(ranked, depositVolume, transactionCount, accountAgeDays);
      const currentRank = current?.rank ?? -1;

      if (!target || target.rank <= currentRank) {
        continue; // already at (or above) the tier they qualify for
      }

      const applied = await this.repo.applyUpgrade(
        customer.id,
        customer.tierId,
        target.id,
        customer.branchId,
        {
          fromTierId: customer.tierId,
          fromTierName: current?.name ?? "Unknown",
          toTierId: target.id,
          toTierName: target.name,
          depositVolume: depositVolume.toString(),
          transactionCount,
          accountAgeDays,
        },
      );

      if (!applied) {
        skippedConcurrentChange += 1;
        continue;
      }

      upgraded += 1;

      // Best-effort upgrade notification; email failure must not abort the batch.
      void sendTierChangeEmail(customer.email, customer.fullName, {
        fromTier: current?.name ?? "Unknown",
        toTier: target.name,
        automated: true,
      }).catch((err) => console.error("Failed to send tier upgrade email:", err));

      upgrades.push({
        customerId: customer.id,
        fromTier: current?.name ?? "Unknown",
        toTier: target.name,
        depositVolume: depositVolume.toString(),
        transactionCount,
        accountAgeDays,
      });
    }

    const finished = Date.now();
    return {
      startedAt: new Date(start).toISOString(),
      finishedAt: new Date(finished).toISOString(),
      durationMs: finished - start,
      tiersConsidered: tiers.length,
      customersEvaluated: customers.length,
      upgraded,
      skippedConcurrentChange,
      upgrades,
    };
  }

  /**
   * Order tiers low→high so an index becomes a comparable rank. A tier is "higher"
   * when it demands more: primarily a larger qualifying deposit volume, then more
   * transactions, then more account age, then a larger daily limit as a tiebreaker.
   */
  private rankTiers(tiers: Awaited<ReturnType<TierEvaluationRepository["listTiers"]>>): RankedTier[] {
    return [...tiers]
      .sort(
        (a, b) =>
          a.qualifyingDepositVolume.comparedTo(b.qualifyingDepositVolume) ||
          a.qualifyingTxCount - b.qualifyingTxCount ||
          a.qualifyingAccountDays - b.qualifyingAccountDays ||
          a.maxDailyAmount.comparedTo(b.maxDailyAmount),
      )
      .map((tier, rank) => ({
        id: tier.id,
        name: tier.name,
        rank,
        qualifyingDepositVolume: tier.qualifyingDepositVolume,
        qualifyingAccountDays: tier.qualifyingAccountDays,
        qualifyingTxCount: tier.qualifyingTxCount,
      }));
  }

  /** Highest-ranked tier whose every threshold the customer meets, or null. */
  private bestEligibleTier(
    ranked: RankedTier[],
    depositVolume: Prisma.Decimal,
    transactionCount: number,
    accountAgeDays: number,
  ): RankedTier | null {
    for (let i = ranked.length - 1; i >= 0; i--) {
      const tier = ranked[i]!;
      if (
        depositVolume.greaterThanOrEqualTo(tier.qualifyingDepositVolume) &&
        transactionCount >= tier.qualifyingTxCount &&
        accountAgeDays >= tier.qualifyingAccountDays
      ) {
        return tier;
      }
    }
    return null;
  }
}
