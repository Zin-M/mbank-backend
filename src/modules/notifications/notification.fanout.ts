import prisma from "../../prisma/client.js";
import type { Prisma } from "../../generated/prisma/client.js";

// Persists an inbox row per recipient of a realtime event, mirroring the socket room
// model (manager events → all Admins + the branch's managers; customer events → that
// customer). Fire-and-forget: a persistence failure must never break the triggering
// business action.

export interface FanoutInput {
  eventType: string;
  title: string;
  body?: string | null;
  /** Full realtime event payload, stored as JSON for the inbox detail view. */
  metadata?: object;
}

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
