import { SystemSettingsRepository } from "./system-settings.repository.js";
import { updateSystemSettingsSchema } from "./system-settings.schema.js";
import type { UpdateSystemSettingsInput } from "./system-settings.schema.js";
import { invalidateSystemFlagsCache } from "./system-settings.cache.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { AUDIT_ACTIONS } from "../audit/audit.constants.js";

export class SystemSettingsService {
  private settingsRepo: SystemSettingsRepository;

  constructor() {
    this.settingsRepo = new SystemSettingsRepository();
  }

  async getSettings() {
    const settings = await this.settingsRepo.getSettings();
    return this.toResponse(settings);
  }

  async updateSettings(managerId: string, data: unknown, ipAddress?: string) {
    const validated = updateSystemSettingsSchema.parse(data);
    const updateData = this.buildUpdateData(validated, managerId);

    // Record old -> new for every field in the request (limits, maintenance mode, ...).
    const before: Record<string, unknown> = this.toResponse(await this.settingsRepo.getSettings());
    const changes: Record<string, { from: string | null; to: string | null }> = {};
    for (const [field, value] of Object.entries(validated)) {
      const old = before[field];
      const from = old === null || old === undefined ? null : String(old);
      const to = value === null || value === undefined ? null : String(value);
      if (from !== to) changes[field] = { from, to };
    }

    const settings = await this.settingsRepo.updateSettings(updateData, {
      actorType: "Manager",
      managerId,
      actionType: AUDIT_ACTIONS.SYSTEM_SETTINGS_UPDATED,
      targetType: "SystemSettings",
      targetId: String(before.id ?? 1),
      metadata: { changes },
      ipAddress,
    });
    invalidateSystemFlagsCache();
    return this.toResponse(settings);
  }

  private buildUpdateData(
    data: UpdateSystemSettingsInput,
    managerId: string,
  ): Prisma.SystemSettingUncheckedUpdateInput {
    const updateData: Prisma.SystemSettingUncheckedUpdateInput = {
      updatedBy: managerId,
      updatedAt: new Date(),
    };

    if (data.maintenanceMode !== undefined) {
      updateData.maintenanceMode = data.maintenanceMode;
    }
    if (data.defaultDailyCountLimit !== undefined) {
      updateData.defaultDailyCountLimit = data.defaultDailyCountLimit;
    }
    if (data.defaultDailyAmountLimit !== undefined) {
      updateData.defaultDailyAmountLimit = data.defaultDailyAmountLimit;
    }
    if (data.maxAmountPerTransaction !== undefined) {
      updateData.maxAmountPerTransaction = data.maxAmountPerTransaction;
    }
    if (data.highValueAlertThreshold !== undefined) {
      updateData.highValueAlertThreshold = data.highValueAlertThreshold;
    }
    if (data.workingHoursStart !== undefined) {
      updateData.workingHoursStart = this.timeStringToDate(data.workingHoursStart);
    }
    if (data.workingHoursEnd !== undefined) {
      updateData.workingHoursEnd = this.timeStringToDate(data.workingHoursEnd);
    }
    if (data.noticeAnnouncement !== undefined) {
      updateData.noticeAnnouncement = data.noticeAnnouncement || null;
    }

    return updateData;
  }

  private toResponse(settings: Awaited<ReturnType<SystemSettingsRepository["getSettings"]>>) {
    return {
      id: settings.id,
      maintenanceMode: settings.maintenanceMode,
      defaultDailyCountLimit: settings.defaultDailyCountLimit,
      defaultDailyAmountLimit: settings.defaultDailyAmountLimit,
      maxAmountPerTransaction: settings.maxAmountPerTransaction,
      highValueAlertThreshold: settings.highValueAlertThreshold,
      workingHoursStart: this.dateToTimeString(settings.workingHoursStart),
      workingHoursEnd: this.dateToTimeString(settings.workingHoursEnd),
      noticeAnnouncement: settings.noticeAnnouncement,
      updatedBy: settings.updatedBy,
      updatedByManager: settings.updatedByManager,
      updatedAt: settings.updatedAt,
    };
  }

  private timeStringToDate(value: string) {
    const normalized = value.length === 5 ? `${value}:00` : value;
    return new Date(`1970-01-01T${normalized}.000Z`);
  }

  private dateToTimeString(value: Date) {
    const hours = value.getUTCHours().toString().padStart(2, "0");
    const minutes = value.getUTCMinutes().toString().padStart(2, "0");
    const seconds = value.getUTCSeconds().toString().padStart(2, "0");

    return `${hours}:${minutes}:${seconds}`;
  }
}
