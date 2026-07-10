import { z } from "zod";

export const ticketCategorySchema = z.enum([
  "General",
  "Transaction",
  "Account",
  "Card",
  "Complaint",
  "Other",
]);

export const ticketStatusSchema = z.enum([
  "Open",
  "In_Progress",
  "Resolved",
  "Closed",
]);

export const ticketIdParamSchema = z.object({
  ticketId: z.string().uuid({ message: "A valid ticket ID is required" }),
});

const messageText = z
  .string()
  .trim()
  .min(1, { message: "Message cannot be empty" })
  .max(5000, { message: "Message must be at most 5000 characters" });

// ─── Customer inputs ─────────────────────────────────

export const createTicketSchema = z.object({
  category: ticketCategorySchema,
  subject: z
    .string()
    .trim()
    .min(3, { message: "Subject must be at least 3 characters" })
    .max(200, { message: "Subject must be at most 200 characters" }),
  message: messageText,
});

export const addMessageSchema = z.object({
  message: messageText,
});

export const listMyTicketsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: ticketStatusSchema.optional(),
});

// ─── Manager inputs ──────────────────────────────────

export const managerListTicketsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: ticketStatusSchema.optional(),
  category: ticketCategorySchema.optional(),
  customerId: z.string().uuid({ message: "A valid customer ID is required" }).optional(),
  assignedToMe: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((v) => v === true || v === "true")
    .optional(),
});

export const updateTicketSchema = z
  .object({
    status: ticketStatusSchema.optional(),
    assignToMe: z
      .union([z.boolean(), z.enum(["true", "false"])])
      .transform((v) => v === true || v === "true")
      .optional(),
  })
  .refine((data) => data.status !== undefined || data.assignToMe !== undefined, {
    message: "Provide a status and/or assignToMe",
  });

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type AddMessageInput = z.infer<typeof addMessageSchema>;
export type ListMyTicketsQueryInput = z.infer<typeof listMyTicketsQuerySchema>;
export type ManagerListTicketsQueryInput = z.infer<typeof managerListTicketsQuerySchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
