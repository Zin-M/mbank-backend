import type { Request, Response, NextFunction } from "express";
import { NotificationService } from "./notification.service.js";
import { successResponse } from "../../utils/api-response.js";

export class NotificationController {
  private service: NotificationService;

  constructor() {
    this.service = new NotificationService();
  }

  // ─── Manager inbox ─────────────────────────────────

  listManagerNotifications = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listNotifications(
        { managerId: req.manager!.managerId },
        req.query,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  managerUnreadCount = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.unreadCount({ managerId: req.manager!.managerId });
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  markManagerNotificationRead = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.markRead(
        { managerId: req.manager!.managerId },
        req.params.notificationId as string,
      );
      res.json(successResponse(result, "Notification marked as read"));
    } catch (error) {
      next(error);
    }
  };

  markManagerNotificationUnread = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.markUnread(
        { managerId: req.manager!.managerId },
        req.params.notificationId as string,
      );
      res.json(successResponse(result, "Notification marked as unread"));
    } catch (error) {
      next(error);
    }
  };

  markAllManagerNotificationsRead = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.markAllRead({ managerId: req.manager!.managerId });
      res.json(successResponse(result, "All notifications marked as read"));
    } catch (error) {
      next(error);
    }
  };

  // ─── Customer inbox ────────────────────────────────

  listCustomerNotifications = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listNotifications(
        { customerId: req.customer!.customerId },
        req.query,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  customerUnreadCount = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.unreadCount({ customerId: req.customer!.customerId });
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  markCustomerNotificationRead = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.markRead(
        { customerId: req.customer!.customerId },
        req.params.notificationId as string,
      );
      res.json(successResponse(result, "Notification marked as read"));
    } catch (error) {
      next(error);
    }
  };

  markCustomerNotificationUnread = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.markUnread(
        { customerId: req.customer!.customerId },
        req.params.notificationId as string,
      );
      res.json(successResponse(result, "Notification marked as unread"));
    } catch (error) {
      next(error);
    }
  };

  markAllCustomerNotificationsRead = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.markAllRead({ customerId: req.customer!.customerId });
      res.json(successResponse(result, "All notifications marked as read"));
    } catch (error) {
      next(error);
    }
  };
}
