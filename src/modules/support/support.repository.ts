import prisma from "../../prisma/client.js";
import type { Prisma, TicketCategory, TicketStatus } from "../../generated/prisma/client.js";

export class SupportRepository {
  private readonly ticketSummarySelect = {
    id: true,
    customerId: true,
    managerId: true,
    category: true,
    subject: true,
    status: true,
    createdAt: true,
    updatedAt: true,
    customer: { select: { id: true, fullName: true, email: true, branchId: true } },
    manager: { select: { id: true, fullName: true } },
    _count: { select: { messages: true } },
  } as const;

  private readonly messageSelect = {
    id: true,
    senderType: true,
    customerId: true,
    managerId: true,
    messageText: true,
    createdAt: true,
    customer: { select: { fullName: true } },
    manager: { select: { fullName: true } },
  } as const;

  async findManagerById(managerId: string) {
    return prisma.manager.findUnique({
      where: { id: managerId },
      select: { id: true, branchId: true, role: true, isActive: true },
    });
  }

  /** Lightweight fetch for access checks (ownership / branch scoping). */
  async findTicketMeta(ticketId: string) {
    return prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        customerId: true,
        managerId: true,
        status: true,
        customer: { select: { branchId: true } },
      },
    });
  }

  async findTicketWithMessages(ticketId: string) {
    return prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: {
        ...this.ticketSummarySelect,
        messages: {
          select: this.messageSelect,
          orderBy: { createdAt: "asc" },
        },
      },
    });
  }

  async createTicketWithFirstMessage(data: {
    customerId: string;
    category: TicketCategory;
    subject: string;
    message: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.create({
        data: {
          customerId: data.customerId,
          category: data.category,
          subject: data.subject,
          status: "Open",
        },
      });

      await tx.ticketMessage.create({
        data: {
          ticketId: ticket.id,
          senderType: "Customer",
          customerId: data.customerId,
          messageText: data.message,
        },
      });

      return tx.supportTicket.findUniqueOrThrow({
        where: { id: ticket.id },
        select: {
          ...this.ticketSummarySelect,
          messages: { select: this.messageSelect, orderBy: { createdAt: "asc" } },
        },
      });
    });
  }

  /**
   * Append a message and (optionally) transition the ticket's status/assignment,
   * atomically. The ticket's updatedAt bumps automatically via @updatedAt.
   */
  async addMessage(
    ticketId: string,
    message: {
      senderType: "Customer" | "Manager";
      customerId?: string | null;
      managerId?: string | null;
      messageText: string;
    },
    ticketUpdate?: Prisma.SupportTicketUpdateInput,
  ) {
    return prisma.$transaction(async (tx) => {
      const created = await tx.ticketMessage.create({
        data: {
          ticketId,
          senderType: message.senderType,
          customerId: message.customerId ?? null,
          managerId: message.managerId ?? null,
          messageText: message.messageText,
        },
        select: this.messageSelect,
      });

      // Always touch the ticket so updatedAt reflects the latest activity.
      await tx.supportTicket.update({
        where: { id: ticketId },
        data: ticketUpdate ?? { updatedAt: new Date() },
      });

      return created;
    });
  }

  async updateTicket(ticketId: string, data: Prisma.SupportTicketUpdateInput) {
    return prisma.supportTicket.update({
      where: { id: ticketId },
      data,
      select: this.ticketSummarySelect,
    });
  }

  async listTickets(where: Prisma.SupportTicketWhereInput, page: number, limit: number) {
    const skip = (page - 1) * limit;

    const [tickets, total] = await prisma.$transaction([
      prisma.supportTicket.findMany({
        where,
        select: this.ticketSummarySelect,
        orderBy: { updatedAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.supportTicket.count({ where }),
    ]);

    return { tickets, total };
  }
}

export type { TicketCategory, TicketStatus };
