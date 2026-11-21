import prisma from "../../prisma/client.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { writeAuditLog, type AuditEntry } from "../audit/audit.repository.js";

const SYSTEM_SETTINGS_ID = 1;

export class SystemSettingsRepository {
  private readonly settingsSelect = {
    id: true,
    maintenanceMode: true,
    defaultDailyCountLimit: true,
    defaultDailyAmountLimit: true,
    maxAmountPerTransaction: true,
    highValueAlertThreshold: true,
    workingHoursStart: true,
    workingHoursEnd: true,
    noticeAnnouncement: true,
    updatedBy: true,
    updatedAt: true,
    updatedByManager: {
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
      },
    },
  } as const;

  async getSettings() {
    return prisma.systemSetting.upsert({
      where: { id: SYSTEM_SETTINGS_ID },
      create: { id: SYSTEM_SETTINGS_ID },
      update: {},
      select: this.settingsSelect,
    });
  }

  async updateSettings(data: Prisma.SystemSettingUncheckedUpdateInput, audit?: AuditEntry) {
    await prisma.systemSetting.upsert({
      where: { id: SYSTEM_SETTINGS_ID },
      create: { id: SYSTEM_SETTINGS_ID },
      update: {},
    });

    // The change and its audit row commit together.
    return prisma.$transaction(async (tx) => {
      const updated = await tx.systemSetting.update({
        where: { id: SYSTEM_SETTINGS_ID },
        data,
        select: this.settingsSelect,
      });
      if (audit) await writeAuditLog(tx, audit);
      return updated;
    });
  }
}
