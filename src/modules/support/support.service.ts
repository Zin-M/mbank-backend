import { SupportRepository } from "./support.repository.js";
import {
  createTicketSchema,
  addMessageSchema,
  listMyTicketsQuerySchema,
  managerListTicketsQuerySchema,
  updateTicketSchema,
  ticketIdParamSchema,
} from "./support.schema.js";
import { HttpError } from "../../utils/http-error.js";
import type { Prisma } from "../../generated/prisma/client.js";
import {
  emitSupportTicketCreated,
  emitSupportMessageToStaff,
  emitSupportMessageToCustomer,
} from "../../realtime/monitor.js";

const PREVIEW_LEN = 120;
const preview = (text: string) =>
  text.length > PREVIEW_LEN ? `${text.slice(0, PREVIEW_LEN)}…` : text;

export class SupportService {
  private repo: SupportRepository;

  constructor() {
    this.repo = new SupportRepository();
  }

  // ─── Customer ──────────────────────────────────────

  async createTicket(customerId: string, body: unknown) {
    const validated = createTicketSchema.parse(body);
    const ticket = await this.repo.createTicketWithFirstMessage({
      customerId,
      category: validated.category,
      subject: validated.subject,
      message: validated.message,
    });

    // Notify branch staff + admins that a new ticket needs attention.
    emitSupportTicketCreated({
      ticketId: ticket.id,
      subject: ticket.subject,
      category: ticket.category,
      status: ticket.status,
      customerId: ticket.customerId,
      customerName: ticket.customer.fullName,
      branchId: ticket.customer.branchId,
      at: new Date().toISOString(),
    });

    return ticket;
  }

  async listMyTickets(customerId: string, query: unknown) {
    const validated = listMyTicketsQuerySchema.parse(query);

    const where: Prisma.SupportTicketWhereInput = { customerId };
    if (validated.status) where.status = validated.status;

    const { tickets, total } = await this.repo.listTickets(where, validated.page, validated.limit);
    return this.paginate(tickets, total, validated.page, validated.limit);
  }

  async getMyTicket(customerId: string, ticketId: string) {
    const param = ticketIdParamSchema.parse({ ticketId });
    const ticket = await this.repo.findTicketWithMessages(param.ticketId);
    if (!ticket || ticket.customerId !== customerId) {
      throw new HttpError(404, "Ticket not found");
    }
    return ticket;
  }

  async replyToMyTicket(customerId: string, ticketId: string, body: unknown) {
    const param = ticketIdParamSchema.parse({ ticketId });
    const validated = addMessageSchema.parse(body);

    const meta = await this.repo.findTicketMeta(param.ticketId);
    if (!meta || meta.customerId !== customerId) {
      throw new HttpError(404, "Ticket not found");
    }
    if (meta.status === "Closed") {
      throw new HttpError(409, "This ticket is closed. Please open a new ticket.");
    }

    // A customer reply on a resolved ticket reopens the conversation.
    const ticketUpdate: Prisma.SupportTicketUpdateInput | undefined =
      meta.status === "Resolved" ? { status: "In_Progress" } : undefined;

    const message = await this.repo.addMessage(
      param.ticketId,
      { senderType: "Customer", customerId, messageText: validated.message },
      ticketUpdate,
    );

    const ticket = await this.repo.findTicketWithMessages(param.ticketId);

    // Notify staff of the customer's reply.
    if (ticket) {
      emitSupportMessageToStaff({
        ticketId: ticket.id,
        subject: ticket.subject,
        status: ticket.status,
        messageId: message.id,
        senderType: "Customer",
        senderName: ticket.customer.fullName,
        preview: preview(validated.message),
        customerId: ticket.customerId,
        branchId: ticket.customer.branchId,
        at: new Date().toISOString(),
      });
    }

    return { message, ticket };
  }

  // ─── Manager ───────────────────────────────────────

  async listTickets(managerId: string, query: unknown) {
    const manager = await this.getActiveManager(managerId);
    const validated = managerListTicketsQuerySchema.parse(query);

    const where: Prisma.SupportTicketWhereInput = {};
    if (validated.status) where.status = validated.status;
    if (validated.category) where.category = validated.category;
    if (validated.customerId) where.customerId = validated.customerId;
    if (validated.assignedToMe) where.managerId = manager.id;

    // Branch managers only see tickets opened by customers in their own branch.
    if (manager.role !== "Admin") {
      where.customer = { branchId: manager.branchId };
    }

    const { tickets, total } = await this.repo.listTickets(where, validated.page, validated.limit);
    return this.paginate(tickets, total, validated.page, validated.limit);
  }

  async getTicket(managerId: string, ticketId: string) {
    const manager = await this.getActiveManager(managerId);
    const param = ticketIdParamSchema.parse({ ticketId });

    const ticket = await this.repo.findTicketWithMessages(param.ticketId);
    if (!ticket) {
      throw new HttpError(404, "Ticket not found");
    }
    this.assertBranchAccess(manager, ticket.customer.branchId);
    return ticket;
  }

  async replyToTicket(managerId: string, ticketId: string, body: unknown) {
    const manager = await this.getActiveManager(managerId);
    const param = ticketIdParamSchema.parse({ ticketId });
    const validated = addMessageSchema.parse(body);

    const meta = await this.repo.findTicketMeta(param.ticketId);
    if (!meta) {
      throw new HttpError(404, "Ticket not found");
    }
    this.assertBranchAccess(manager, meta.customer.branchId);
    if (meta.status === "Closed") {
      throw new HttpError(409, "This ticket is closed. Reopen it before replying.");
    }

    // First staff reply takes ownership and moves the ticket into progress.
    const ticketUpdate: Prisma.SupportTicketUpdateInput = {};
    if (!meta.managerId) ticketUpdate.manager = { connect: { id: manager.id } };
    if (meta.status === "Open") ticketUpdate.status = "In_Progress";

    const message = await this.repo.addMessage(
      param.ticketId,
      { senderType: "Manager", managerId: manager.id, messageText: validated.message },
      Object.keys(ticketUpdate).length > 0 ? ticketUpdate : undefined,
    );

    const ticket = await this.repo.findTicketWithMessages(param.ticketId);

    // Notify the ticket's owner that staff replied.
    if (ticket) {
      emitSupportMessageToCustomer({
        ticketId: ticket.id,
        subject: ticket.subject,
        status: ticket.status,
        messageId: message.id,
        senderType: "Manager",
        senderName: message.manager?.fullName ?? "Support",
        preview: preview(validated.message),
        customerId: ticket.customerId,
        branchId: ticket.customer.branchId,
        at: new Date().toISOString(),
      });
    }

    return { message, ticket };
  }

  async updateTicket(managerId: string, ticketId: string, body: unknown) {
    const manager = await this.getActiveManager(managerId);
    const param = ticketIdParamSchema.parse({ ticketId });
    const validated = updateTicketSchema.parse(body);

    const meta = await this.repo.findTicketMeta(param.ticketId);
    if (!meta) {
      throw new HttpError(404, "Ticket not found");
    }
    this.assertBranchAccess(manager, meta.customer.branchId);

    const data: Prisma.SupportTicketUpdateInput = {};
    if (validated.status) data.status = validated.status;
    if (validated.assignToMe) data.manager = { connect: { id: manager.id } };

    return this.repo.updateTicket(param.ticketId, data);
  }

  // ─── Helpers ───────────────────────────────────────

  private async getActiveManager(managerId: string) {
    const manager = await this.repo.findManagerById(managerId);
    if (!manager) {
      throw new HttpError(401, "Unauthorized: Manager not found");
    }
    if (!manager.isActive) {
      throw new HttpError(403, "Your account has been deactivated");
    }
    return manager;
  }

  private assertBranchAccess(manager: { role: string; branchId: string }, customerBranchId: string) {
    if (manager.role !== "Admin" && manager.branchId !== customerBranchId) {
      throw new HttpError(403, "Forbidden: Cannot access another branch");
    }
  }

  private paginate<T>(data: T[], total: number, page: number, limit: number) {
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }
}
