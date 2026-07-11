import { NotificationRepository } from "./notification.repository.js";
import type { RecipientWhere } from "./notification.repository.js";
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
} from "./notification.schema.js";
import { HttpError } from "../../utils/http-error.js";
import type { Prisma } from "../../generated/prisma/client.js";

/**
 * Notification inbox service, shared by the manager and customer API surfaces.
 * Every method is scoped to the authenticated recipient — a recipient can only
 * ever read or mutate their own rows.
 */
export class NotificationService {
  private notificationRepo: NotificationRepository;

  constructor() {
    this.notificationRepo = new NotificationRepository();
  }

  async listNotifications(recipient: RecipientWhere, query: unknown) {
    const validated = listNotificationsQuerySchema.parse(query);

    const where: Prisma.NotificationWhereInput = { ...recipient };

    if (validated.status) {
      where.isRead = validated.status === "read";
    }

    if (validated.eventType) {
      where.eventType = validated.eventType;
    }

    const { notifications, total } = await this.notificationRepo.listNotifications(
      where,
      validated.page,
      validated.limit,
    );

    return {
      data: notifications,
      total,
      page: validated.page,
      limit: validated.limit,
      totalPages: Math.ceil(total / validated.limit),
    };
  }

  async unreadCount(recipient: RecipientWhere) {
    const count = await this.notificationRepo.unreadCount(recipient);
    return { unread: count };
  }

  async markRead(recipient: RecipientWhere, notificationId: string) {
    return this.setReadState(recipient, notificationId, true);
  }

  async markUnread(recipient: RecipientWhere, notificationId: string) {
    return this.setReadState(recipient, notificationId, false);
  }

  async markAllRead(recipient: RecipientWhere) {
    const count = await this.notificationRepo.markAllRead(recipient);
    return { markedRead: count };
  }

  private async setReadState(
    recipient: RecipientWhere,
    notificationId: string,
    isRead: boolean,
  ) {
    const param = notificationIdParamSchema.parse({ notificationId });

    const notification = await this.notificationRepo.setReadState(
      param.notificationId,
      recipient,
      isRead,
    );

    if (!notification) {
      throw new HttpError(404, "Notification not found");
    }

    return notification;
  }
}
