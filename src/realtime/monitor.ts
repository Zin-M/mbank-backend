import type { Server } from "socket.io";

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
 *
 * Each event is emitted to the "admins" room plus the originating branch room,
 * so admins see everything while branch managers see only their own branch.
 * Socket.IO de-duplicates delivery when a socket belongs to several target rooms.
 */

let io: Server | null = null;

export const ROOM_ADMINS = "admins";
export const ROOM_MANAGERS = "managers";
export const branchRoom = (branchId: string) => `branch:${branchId}`;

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
  if (!io) return;
  targets(event.branchId).emit("transaction:new", event);
}

export function emitRollback(event: RollbackEvent): void {
  if (!io) return;
  targets(event.branchId).emit("transaction:rolledback", event);
}

export function emitAlert(event: AlertEvent): void {
  if (!io) return;
  targets(event.branchId).emit("alert:new", event);
}

/** An account was frozen by a manager (all future transactions on it are blocked). */
export function emitAccountFrozen(event: AccountStatusEvent): void {
  if (!io) return;
  targets(event.branchId).emit("account:frozen", event);
}

/** A previously frozen account was reinstated by a manager. */
export function emitAccountUnfrozen(event: AccountStatusEvent): void {
  if (!io) return;
  targets(event.branchId).emit("account:unfrozen", event);
}

/** Number of manager sockets currently connected (for the health endpoint). */
export function connectedManagerCount(): number {
  if (!io) return 0;
  return io.sockets.adapter.rooms.get(ROOM_MANAGERS)?.size ?? 0;
}
