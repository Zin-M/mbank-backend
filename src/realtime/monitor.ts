import type { Server } from "socket.io";
import {
  fanoutToBranchStaff,
  fanoutToCustomer,
} from "../modules/notifications/notification.fanout.js";

/**
 * Real-time monitoring hub.
 *
 * Holds the Socket.IO server reference and exposes typed emit helpers so the
 * service layer can broadcast live events without importing socket.io directly.
 *
 * Room model:
 *   - "admins"            → every Admin manager (receives all-branch events)
 *   - "branch:<branchId>" → branch managers of that branch
 *   - "managers"          → every authenticated manager (used for connection counts)
 *   - "customer:<id>"     → a single connected customer (personal notifications)
 *
 * Manager-facing events are emitted to the "admins" room plus the originating
 * branch room, so admins see everything while branch managers see only their own
 * branch. Customer-facing events go to that customer's personal room only.
 * Socket.IO de-duplicates delivery when a socket belongs to several target rooms.
 */

let io: Server | null = null;

export const ROOM_ADMINS = "admins";
export const ROOM_MANAGERS = "managers";
export const branchRoom = (branchId: string) => `branch:${branchId}`;
export const customerRoom = (customerId: string) => `customer:${customerId}`;

export function registerIo(server: Server): void {
  io = server;
}

function targets(branchId: string) {
  return io!.to(ROOM_ADMINS).to(branchRoom(branchId));
}

export interface TransactionEvent {
  id: string;
  type: string;
  amount: string;
  status: string;
  accountNumber: string;
  customerName: string;
  branchId: string;
  createdAt: string;
}

export interface RollbackEvent {
  transactionId: string;
  type: string;
  amount: string;
  accountNumber: string;
  customerName: string;
  branchId: string;
  byManagerId: string;
  at: string;
}

export interface AlertEvent {
  alertId?: string;
  transactionId: string;
  type: string;
  amount: string;
  accountNumber: string;
  customerName: string;
  branchId: string;
  reason: string;
  severity: "high" | "critical";
  at: string;
}

export interface AlertResolvedEvent {
  alertId: string;
  branchId: string;
  resolutionStatus: string;
  byManagerId: string;
  at: string;
}

export interface AccountStatusEvent {
  accountId: string;
  accountNumber: string;
  customerId: string;
  customerName: string;
  branchId: string;
  status: "Active" | "Frozen";
  reason: string | null;
  byManagerId: string;
  at: string;
}

export function emitTransaction(event: TransactionEvent): void {
  fanoutToBranchStaff(event.branchId, {
    eventType: "transaction:new",
    title: "New transaction",
    body: `${event.type} of ${event.amount} on ${event.accountNumber} (${event.customerName})`,
    metadata: { ...event },
  });
  if (!io) return;
  targets(event.branchId).emit("transaction:new", event);
}

export function emitRollback(event: RollbackEvent): void {
  fanoutToBranchStaff(event.branchId, {
    eventType: "transaction:rolledback",
    title: "Transaction rolled back",
    body: `${event.type} of ${event.amount} on ${event.accountNumber} (${event.customerName}) was rolled back`,
    metadata: { ...event },
  });
  if (!io) return;
  targets(event.branchId).emit("transaction:rolledback", event);
}

export function emitAlert(event: AlertEvent): void {
  fanoutToBranchStaff(event.branchId, {
    eventType: "alert:new",
    title: event.severity === "critical" ? "Critical security alert" : "Security alert",
    body: `${event.reason} — ${event.type} of ${event.amount} on ${event.accountNumber} (${event.customerName})`,
    metadata: { ...event },
  });
  if (!io) return;
  targets(event.branchId).emit("alert:new", event);
}

/** A manager resolved (or dismissed) a security alert. */
export function emitAlertResolved(event: AlertResolvedEvent): void {
  fanoutToBranchStaff(event.branchId, {
    eventType: "alert:resolved",
    title: "Security alert resolved",
    body: `Alert marked ${event.resolutionStatus}`,
    metadata: { ...event },
  });
  if (!io) return;
  targets(event.branchId).emit("alert:resolved", event);
}

/** An account was frozen by a manager (all future transactions on it are blocked). */
export function emitAccountFrozen(event: AccountStatusEvent): void {
  fanoutToBranchStaff(event.branchId, {
    eventType: "account:frozen",
    title: "Account frozen",
    body: `Account ${event.accountNumber} (${event.customerName}) was frozen${event.reason ? `: ${event.reason}` : ""}`,
    metadata: { ...event },
  });
  if (!io) return;
  targets(event.branchId).emit("account:frozen", event);
}

/** A previously frozen account was reinstated by a manager. */
export function emitAccountUnfrozen(event: AccountStatusEvent): void {
  fanoutToBranchStaff(event.branchId, {
    eventType: "account:unfrozen",
    title: "Account unfrozen",
    body: `Account ${event.accountNumber} (${event.customerName}) was reinstated`,
    metadata: { ...event },
  });
  if (!io) return;
  targets(event.branchId).emit("account:unfrozen", event);
}

// ─── Customer lifecycle ──────────────────────────────

export interface CustomerRegisteredEvent {
  customerId: string;
  customerName: string;
  email: string;
  branchId: string;
  status: string;
  at: string;
}

/** A new customer signed up → notify branch staff + admins. */
export function emitCustomerRegistered(event: CustomerRegisteredEvent): void {
  fanoutToBranchStaff(event.branchId, {
    eventType: "customer:registered",
    title: "New customer registered",
    body: `${event.customerName} (${event.email}) signed up`,
    metadata: { ...event },
  });
  if (!io) return;
  targets(event.branchId).emit("customer:registered", event);
}

// ─── Support tickets ─────────────────────────────────

export interface SupportTicketEvent {
  ticketId: string;
  subject: string;
  category: string;
  status: string;
  customerId: string;
  customerName: string;
  branchId: string;
  at: string;
}

export interface SupportMessageEvent {
  ticketId: string;
  subject: string;
  status: string;
  messageId: string;
  senderType: "Customer" | "Manager";
  senderName: string;
  preview: string;
  customerId: string;
  branchId: string;
  at: string;
}

/** A customer opened a new support ticket → notify branch staff + admins. */
export function emitSupportTicketCreated(event: SupportTicketEvent): void {
  fanoutToBranchStaff(event.branchId, {
    eventType: "support:ticket:new",
    title: "New support ticket",
    body: `${event.customerName}: ${event.subject}`,
    metadata: { ...event },
  });
  if (!io) return;
  targets(event.branchId).emit("support:ticket:new", event);
}

/** A new message was posted by a customer → notify branch staff + admins. */
export function emitSupportMessageToStaff(event: SupportMessageEvent): void {
  fanoutToBranchStaff(event.branchId, {
    eventType: "support:message:new",
    title: "New support message",
    body: `${event.senderName} on "${event.subject}": ${event.preview}`,
    metadata: { ...event },
  });
  if (!io) return;
  targets(event.branchId).emit("support:message:new", event);
}

/** A staff reply → notify the ticket's owning customer on their personal room. */
export function emitSupportMessageToCustomer(event: SupportMessageEvent): void {
  fanoutToCustomer(event.customerId, {
    eventType: "support:message:new",
    title: "New reply on your support ticket",
    body: `${event.senderName} on "${event.subject}": ${event.preview}`,
    metadata: { ...event },
  });
  if (!io) return;
  io.to(customerRoom(event.customerId)).emit("support:message:new", event);
}

/** Number of manager sockets currently connected (for the health endpoint). */
export function connectedManagerCount(): number {
  if (!io) return 0;
  return io.sockets.adapter.rooms.get(ROOM_MANAGERS)?.size ?? 0;
}
