import { z } from "zod";

export const notificationIdParamSchema = z.object({
  notificationId: z.string().uuid({ message: "A valid notification ID is required" }),
});

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["read", "unread"]).optional(),
  eventType: z.string().trim().min(1).optional(),
});

export type NotificationIdParamInput = z.infer<typeof notificationIdParamSchema>;
export type ListNotificationsQueryInput = z.infer<typeof listNotificationsQuerySchema>;
