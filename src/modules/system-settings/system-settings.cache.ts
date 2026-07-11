import prisma from "../../prisma/client.js";
import { Prisma } from "../../generated/prisma/client.js";

/**
 * Hot-path system configuration read by request middleware and the transaction
 * service. Cached in-memory with a short TTL so we don't hit the DB on every
 * transaction; the cache is also invalidated immediately whenever an admin
 * updates the settings (see system-settings.service).
 */
export interface SystemFlags {
  maintenanceMode: boolean;
  noticeAnnouncement: string | null;
  maxAmountPerTransaction: Prisma.Decimal;
  defaultDailyAmountLimit: Prisma.Decimal;
  defaultDailyCountLimit: number;
  highValueAlertThreshold: Prisma.Decimal;
}

const TTL_MS = 10_000;
let cache: { value: SystemFlags; expires: number } | null = null;

export async function getSystemFlags(): Promise<SystemFlags> {
  if (cache && cache.expires > Date.now()) {
    return cache.value;
  }

  const s = await prisma.systemSetting.findUnique({
    where: { id: 1 },
    select: {
      maintenanceMode: true,
      noticeAnnouncement: true,
      maxAmountPerTransaction: true,
      defaultDailyAmountLimit: true,
      defaultDailyCountLimit: true,
      highValueAlertThreshold: true,
    },
  });

  const value: SystemFlags = {
    maintenanceMode: s?.maintenanceMode ?? false,
    noticeAnnouncement: s?.noticeAnnouncement ?? null,
    maxAmountPerTransaction: s?.maxAmountPerTransaction ?? new Prisma.Decimal(0),
    defaultDailyAmountLimit: s?.defaultDailyAmountLimit ?? new Prisma.Decimal(0),
    defaultDailyCountLimit: s?.defaultDailyCountLimit ?? 0,
    highValueAlertThreshold: s?.highValueAlertThreshold ?? new Prisma.Decimal(10000),
  };

  cache = { value, expires: Date.now() + TTL_MS };
  return value;
}

/** Drop the cached flags so the next read reflects a just-saved settings change. */
export function invalidateSystemFlagsCache(): void {
  cache = null;
}
