import { AccountTierRepository } from "./account-tier.repository.js";
import {
  tierIdParamSchema,
  listAccountTiersQuerySchema,
  createAccountTierSchema,
  updateAccountTierSchema,
} from "./account-tier.schema.js";
import { HttpError } from "../../utils/http-error.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { AuditEntry } from "../audit/audit.repository.js";
import { AUDIT_ACTIONS } from "../audit/audit.constants.js";

export class AccountTierService {
  private tierRepo: AccountTierRepository;

  constructor() {
    this.tierRepo = new AccountTierRepository();
  }

  async listTiers(managerId: string, query: unknown) {
    await this.getActiveManager(managerId);
    const validated = listAccountTiersQuerySchema.parse(query);

    const where: Prisma.AccountTierWhereInput = {};
    if (validated.search) {
      where.name = { contains: validated.search, mode: "insensitive" };
    }

    const { tiers, total } = await this.tierRepo.listTiers(
      where,
      validated.page,
      validated.limit,
    );

    return {
      data: tiers,
      total,
      page: validated.page,
      limit: validated.limit,
      totalPages: Math.ceil(total / validated.limit),
    };
  }

  async getTier(managerId: string, tierId: string) {
    await this.getActiveManager(managerId);
    const validated = tierIdParamSchema.parse({ tierId });

    const tier = await this.tierRepo.findTierById(validated.tierId);
    if (!tier) {
      throw new HttpError(404, "Account tier not found");
    }

    return tier;
  }

  async createTier(managerId: string, data: unknown, ipAddress?: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = createAccountTierSchema.parse(data);

    const existing = await this.tierRepo.findTierByName(validated.name);
    if (existing) {
      throw new HttpError(409, "An account tier with this name already exists");
    }

    const createData: Prisma.AccountTierUncheckedCreateInput = {
      name: validated.name,
      maxDailyAmount: validated.maxDailyAmount ?? 0,
      maxDailyCount: validated.maxDailyCount ?? 0,
      requiresStepUpAuth: validated.requiresStepUpAuth ?? false,
      qualifyingDepositVolume: validated.qualifyingDepositVolume ?? 0,
      qualifyingAccountDays: validated.qualifyingAccountDays ?? 0,
      qualifyingTxCount: validated.qualifyingTxCount ?? 0,
    };

    const audit = this.buildAuditEntry(
      manager.id,
      // Placeholder — the repository fills in the created tier's id atomically.
      "",
      AUDIT_ACTIONS.ACCOUNT_TIER_CREATED,
      { name: validated.name },
      ipAddress,
    );

    return this.tierRepo.createTier(createData, audit);
  }

  async updateTier(managerId: string, tierId: string, data: unknown, ipAddress?: string) {
    const manager = await this.getActiveManager(managerId);
    const param = tierIdParamSchema.parse({ tierId });
    const validated = updateAccountTierSchema.parse(data);

    const tier = await this.tierRepo.findTierById(param.tierId);
    if (!tier) {
      throw new HttpError(404, "Account tier not found");
    }

    if (validated.name && validated.name.toLowerCase() !== tier.name.toLowerCase()) {
      const existing = await this.tierRepo.findTierByName(validated.name);
      if (existing && existing.id !== param.tierId) {
        throw new HttpError(409, "An account tier with this name already exists");
      }
    }

    const updateData: Prisma.AccountTierUncheckedUpdateInput = {};
    if (validated.name !== undefined) updateData.name = validated.name;
    if (validated.maxDailyAmount !== undefined) updateData.maxDailyAmount = validated.maxDailyAmount;
    if (validated.maxDailyCount !== undefined) updateData.maxDailyCount = validated.maxDailyCount;
    if (validated.requiresStepUpAuth !== undefined) updateData.requiresStepUpAuth = validated.requiresStepUpAuth;
    if (validated.qualifyingDepositVolume !== undefined) {
      updateData.qualifyingDepositVolume = validated.qualifyingDepositVolume;
    }
    if (validated.qualifyingAccountDays !== undefined) {
      updateData.qualifyingAccountDays = validated.qualifyingAccountDays;
    }
    if (validated.qualifyingTxCount !== undefined) {
      updateData.qualifyingTxCount = validated.qualifyingTxCount;
    }

    const audit = this.buildAuditEntry(
      manager.id,
      param.tierId,
      AUDIT_ACTIONS.ACCOUNT_TIER_UPDATED,
      { changed: Object.keys(validated) },
      ipAddress,
    );

    return this.tierRepo.updateTier(param.tierId, updateData, audit);
  }

  async deleteTier(managerId: string, tierId: string, ipAddress?: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = tierIdParamSchema.parse({ tierId });

    const tier = await this.tierRepo.findTierById(validated.tierId);
    if (!tier) {
      throw new HttpError(404, "Account tier not found");
    }

    // Guard the foreign-key relation — a tier with customers still assigned must
    // not be deleted (it would orphan those customers / violate the FK).
    if (tier._count.customers > 0) {
      throw new HttpError(
        409,
        `Cannot delete a tier with ${tier._count.customers} customer(s) still assigned to it`,
      );
    }

    const audit = this.buildAuditEntry(
      manager.id,
      validated.tierId,
      AUDIT_ACTIONS.ACCOUNT_TIER_DELETED,
      { name: tier.name },
      ipAddress,
    );

    return this.tierRepo.deleteTier(validated.tierId, audit);
  }

  private async getActiveManager(managerId: string) {
    const manager = await this.tierRepo.findManagerById(managerId);
    if (!manager) {
      throw new HttpError(401, "Unauthorized: Manager not found");
    }

    if (!manager.isActive) {
      throw new HttpError(403, "Your account has been deactivated");
    }

    return manager;
  }

  private buildAuditEntry(
    managerId: string,
    tierId: string,
    actionType: string,
    metadata: Prisma.InputJsonValue,
    ipAddress?: string,
  ): AuditEntry {
    return {
      actorType: "Manager",
      managerId,
      actionType,
      targetType: "AccountTier",
      targetId: tierId,
      metadata,
      ipAddress,
    };
  }
}
