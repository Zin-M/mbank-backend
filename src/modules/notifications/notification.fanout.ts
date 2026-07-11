import prisma from "../../prisma/client.js";
import type { Prisma } from "../../generated/prisma/client.js";

/**
 * Notification fan-out.
 *
 * Persists an inbox row (with read/unread state) for every recipient of a
 * realtime event, mirroring the Socket.IO room model exactly:
 *
 *   - manager events → one row per active Admin + per active manager of the
 *     originating branch (same audience as the "admins" + "branch:<id>" rooms)
 *   - customer events → one row for that customer only
 *
 * Called fire-and-forget from the realtime hub (monitor.ts). Best-effort by
 * design: a notification-persistence failure must never break or roll back the
 * business action that triggered the event.
 */

export interface FanoutInput {
  eventType: string;
  title: string;
  body?: string | null;
  /** Full realtime event payload, stored as JSON for the inbox detail view. */
  metadata?: object;
}

/** Persist a notification for every Admin + every manager of the given branch. */
export function fanoutToBranchStaff(branchId: string, input: FanoutInput): void {
  void (async () => {
    const managers = await prisma.manager.findMany({
      where: {
        isActive: true,
        OR: [{ role: "Admin" }, { branchId }],
      },
      select: { id: true },
    });

    if (managers.length === 0) return;

    await prisma.notification.createMany({
      data: managers.map((manager) => ({
        recipientType: "Manager" as const,
        managerId: manager.id,
        branchId,
        eventType: input.eventType,
        title: input.title,
        body: input.body ?? null,
        metadata: input.metadata as Prisma.InputJsonValue | undefined,
      })),
    });
  })().catch((err) => {
    console.error(`Failed to fan out ${input.eventType} notification:`, err);
  });
}

/** Persist a notification for a single customer's personal inbox. */
export function fanoutToCustomer(customerId: string, input: FanoutInput): void {
  void prisma.notification
    .create({
      data: {
        recipientType: "Customer",
        customerId,
        eventType: input.eventType,
        title: input.title,
        body: input.body ?? null,
        metadata: input.metadata as Prisma.InputJsonValue | undefined,
      },
    })
    .catch((err) => {
      console.error(`Failed to persist ${input.eventType} notification:`, err);
    });
}
