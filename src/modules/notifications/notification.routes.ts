import { Router } from "express";
import { authenticate } from "../../middlewares/auth.js";
import { NotificationController } from "./notification.controller.js";

const router = Router();
const controller = new NotificationController();

router.use(authenticate);

/**
 * @openapi
 * /api/notifications:
 *   get:
 *     tags:
 *       - Notifications
 *     summary: List my notifications (customer)
 *     description: Paginated inbox of the authenticated customer's notifications, newest first.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [read, unread]
 *         description: Filter by read state.
 *       - in: query
 *         name: eventType
 *         schema:
 *           type: string
 *           example: "support:message:new"
 *         description: Filter by originating realtime event type.
 *     responses:
 *       200:
 *         description: Paginated list of notifications
 *       401:
 *         description: Unauthorized
 */
router.get("/", controller.listCustomerNotifications);

/**
 * @openapi
 * /api/notifications/unread-count:
 *   get:
 *     tags:
 *       - Notifications
 *     summary: Get my unread notification count (customer)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Unread count
 *       401:
 *         description: Unauthorized
 */
router.get("/unread-count", controller.customerUnreadCount);

/**
 * @openapi
 * /api/notifications/read-all:
 *   patch:
 *     tags:
 *       - Notifications
 *     summary: Mark all my notifications as read (customer)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All notifications marked as read
 *       401:
 *         description: Unauthorized
 */
router.patch("/read-all", controller.markAllCustomerNotificationsRead);

/**
 * @openapi
 * /api/notifications/{notificationId}/read:
 *   patch:
 *     tags:
 *       - Notifications
 *     summary: Mark a notification as read (customer)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: notificationId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Notification marked as read
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Notification not found
 */
router.patch("/:notificationId/read", controller.markCustomerNotificationRead);

/**
 * @openapi
 * /api/notifications/{notificationId}/unread:
 *   patch:
 *     tags:
 *       - Notifications
 *     summary: Mark a notification as unread (customer)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: notificationId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Notification marked as unread
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Notification not found
 */
router.patch("/:notificationId/unread", controller.markCustomerNotificationUnread);

export default router;
