import { Router } from "express";
import { SupportController } from "./support.controller.js";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";

const router = Router();
const controller = new SupportController();

router.use(authenticateManager, authorizeRoles("Admin", "Branch_Manager"));

/**
 * @openapi
 * components:
 *   schemas:
 *     UpdateTicketInput:
 *       type: object
 *       properties:
 *         status:
 *           type: string
 *           enum: [Open, In_Progress, Resolved, Closed]
 *         assignToMe:
 *           type: boolean
 */

/**
 * @openapi
 * /api/manager/support/tickets:
 *   get:
 *     tags:
 *       - Support (Manager)
 *     summary: List support tickets (branch-scoped)
 *     description: Admin managers see all tickets; Branch Managers see only tickets from customers in their own branch.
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
 *       - in: query
 *         name: category
 *         schema: { type: string, enum: [General, Transaction, Account, Card, Complaint, Other] }
 *       - in: query
 *         name: customerId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: assignedToMe
 *         schema: { type: boolean }
 *     responses:
 *       200:
 *         description: Ticket list
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/tickets", controller.listTickets);

/**
 * @openapi
 * /api/manager/support/tickets/{ticketId}:
 *   get:
 *     tags:
 *       - Support (Manager)
 *     summary: View a ticket with its full message thread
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
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Ticket not found
 *   patch:
 *     tags:
 *       - Support (Manager)
 *     summary: Update a ticket's status and/or assign it to yourself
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
 *             $ref: '#/components/schemas/UpdateTicketInput'
 *     responses:
 *       200:
 *         description: Ticket updated
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Ticket not found
 */
router.get("/tickets/:ticketId", controller.getTicket);
router.patch("/tickets/:ticketId", controller.updateTicket);

/**
 * @openapi
 * /api/manager/support/tickets/{ticketId}/messages:
 *   post:
 *     tags:
 *       - Support (Manager)
 *     summary: Reply to a ticket as staff
 *     description: >
 *       Appends a staff message to the thread. The first staff reply takes ownership
 *       of the ticket (assigns it to you) and moves an Open ticket to In_Progress.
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
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Ticket not found
 *       409:
 *         description: Ticket is closed
 */
router.post("/tickets/:ticketId/messages", controller.replyToTicket);

export default router;
