import { Router } from "express";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";
import { NotificationController } from "./notification.controller.js";

const router = Router();
const controller = new NotificationController();

router.use(authenticateManager, authorizeRoles("Admin", "Branch_Manager"));

/**
 * @openapi
 * /api/manager/notifications:
 *   get:
 *     tags:
 *       - Notifications
 *     summary: List my notifications (manager)
 *     description: Paginated inbox of the authenticated manager's notifications, newest first.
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
 *           example: "alert:new"
 *         description: Filter by originating realtime event type.
 *     responses:
 *       200:
 *         description: Paginated list of notifications
 *       401:
 *         description: Unauthorized
 */
router.get("/", controller.listManagerNotifications);

/**
 * @openapi
 * /api/manager/notifications/unread-count:
 *   get:
 *     tags:
 *       - Notifications
 *     summary: Get my unread notification count (manager)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Unread count
 *       401:
 *         description: Unauthorized
 */
router.get("/unread-count", controller.managerUnreadCount);

/**
 * @openapi
 * /api/manager/notifications/read-all:
 *   patch:
 *     tags:
 *       - Notifications
 *     summary: Mark all my notifications as read (manager)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All notifications marked as read
 *       401:
 *         description: Unauthorized
 */
router.patch("/read-all", controller.markAllManagerNotificationsRead);

/**
 * @openapi
 * /api/manager/notifications/{notificationId}/read:
 *   patch:
 *     tags:
 *       - Notifications
 *     summary: Mark a notification as read (manager)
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
router.patch("/:notificationId/read", controller.markManagerNotificationRead);

/**
 * @openapi
 * /api/manager/notifications/{notificationId}/unread:
 *   patch:
 *     tags:
 *       - Notifications
 *     summary: Mark a notification as unread (manager)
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
router.patch("/:notificationId/unread", controller.markManagerNotificationUnread);

export default router;
