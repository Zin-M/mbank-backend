import { Router } from "express";
import { SupportController } from "./support.controller.js";
import { authenticate } from "../../middlewares/auth.js";

const router = Router();
const controller = new SupportController();

router.use(authenticate);

/**
 * @openapi
 * components:
 *   schemas:
 *     CreateTicketInput:
 *       type: object
 *       required:
 *         - category
 *         - subject
 *         - message
 *       properties:
 *         category:
 *           type: string
 *           enum: [General, Transaction, Account, Card, Complaint, Other]
 *         subject:
 *           type: string
 *           minLength: 3
 *           maxLength: 200
 *         message:
 *           type: string
 *           minLength: 1
 *           maxLength: 5000
 *     TicketMessageInput:
 *       type: object
 *       required:
 *         - message
 *       properties:
 *         message:
 *           type: string
 *           minLength: 1
 *           maxLength: 5000
 */

/**
 * @openapi
 * /api/support/tickets:
 *   post:
 *     tags:
 *       - Support (Customer)
 *     summary: Open a new support ticket
 *     description: Creates a categorized support ticket with an initial message. Status starts as Open.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateTicketInput'
 *     responses:
 *       201:
 *         description: Support ticket created
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *   get:
 *     tags:
 *       - Support (Customer)
 *     summary: List my support tickets
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [Open, In_Progress, Resolved, Closed] }
 *     responses:
 *       200:
 *         description: Ticket list
 *       401:
 *         description: Unauthorized
 */
router.post("/tickets", controller.createTicket);
router.get("/tickets", controller.listMyTickets);

/**
 * @openapi
 * /api/support/tickets/{ticketId}:
 *   get:
 *     tags:
 *       - Support (Customer)
 *     summary: View one of my tickets with its full message thread
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Ticket with messages
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Ticket not found
 */
router.get("/tickets/:ticketId", controller.getMyTicket);

/**
 * @openapi
 * /api/support/tickets/{ticketId}/messages:
 *   post:
 *     tags:
 *       - Support (Customer)
 *     summary: Reply to one of my tickets
 *     description: Appends a message to the thread. Replying to a Resolved ticket reopens it. Closed tickets cannot be replied to.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/TicketMessageInput'
 *     responses:
 *       201:
 *         description: Reply sent
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Ticket not found
 *       409:
 *         description: Ticket is closed
 */
router.post("/tickets/:ticketId/messages", controller.replyToMyTicket);

export default router;
