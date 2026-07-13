import prisma from "../../prisma/client.js";
import type { Prisma } from "../../generated/prisma/client.js";

// Recipient scope applied to every query, so a caller only sees/mutates their own rows.
export type RecipientWhere =
  | { managerId: string }
  | { customerId: string };

export class NotificationRepository {
  private readonly notificationSelect = {
    id: true,
    eventType: true,
    title: true,
    body: true,
    metadata: true,
    isRead: true,
    readAt: true,
    createdAt: true,
  } as const;

  async listNotifications(
    where: Prisma.NotificationWhereInput,
    page: number,
    limit: number,
  ) {
    const skip = (page - 1) * limit;

    const [notifications, total] = await prisma.$transaction([
      prisma.notification.findMany({
        where,
        select: this.notificationSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where }),
    ]);

    return { notifications, total };
  }

  async unreadCount(recipient: RecipientWhere) {
    return prisma.notification.count({
      where: { ...recipient, isRead: false },
    });
  }

  // Guarded by recipient ownership; returns null when no row matched (not found/not owned).
  async setReadState(
    notificationId: string,
    recipient: RecipientWhere,
    isRead: boolean,
  ) {
    const updated = await prisma.notification.updateMany({
      where: { id: notificationId, ...recipient },
      data: { isRead, readAt: isRead ? new Date() : null },
    });

    if (updated.count === 0) {
      return null;
    }

    return prisma.notification.findUniqueOrThrow({
      where: { id: notificationId },
      select: this.notificationSelect,
    });
  }

  async markAllRead(recipient: RecipientWhere) {
    const updated = await prisma.notification.updateMany({
      where: { ...recipient, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    return updated.count;
  }
}
