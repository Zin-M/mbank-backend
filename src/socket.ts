import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import config from "./config/index.js";
import { verifyAccessToken } from "./utils/jwt.js";
import prisma from "./prisma/client.js";
import {
  registerIo,
  ROOM_ADMINS,
  ROOM_MANAGERS,
  branchRoom,
  customerRoom,
} from "./realtime/monitor.js";

type ManagerPrincipal = { type: "manager"; id: string; branchId: string; role: string };
type CustomerPrincipal = { type: "customer"; id: string; branchId: string };
type Principal = ManagerPrincipal | CustomerPrincipal;

/**
 * Create and attach a Socket.IO server to the given HTTP server.
 *
 * Both managers and customers may connect by passing their access token in the
 * handshake auth payload:
 *
 *   io(url, { auth: { token: "<accessToken>" } })
 *
 * Managers are placed into monitoring rooms (admins / branch) so the hub can push
 * branch-scoped live events. Customers are placed into a private `customer:<id>`
 * room and only ever receive their own notifications (e.g. support replies).
 *
 * @returns The configured Socket.IO `Server` instance.
 */
export function initializeSocket(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: config.CORS_ORIGIN,
    },
  });

  // ─── Authentication handshake (managers + customers) ───
  io.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        (socket.handshake.headers.authorization?.replace("Bearer ", ""));

      if (!token) {
        return next(new Error("Unauthorized: missing token"));
      }

      // Customer and manager tokens share a signing secret; the payload shape
      // (presence of `role`/`managerId` vs `customerId`) tells them apart.
      const payload = verifyAccessToken(token) as {
        managerId?: string;
        customerId?: string;
        role?: string;
      };

      if (payload.role && payload.managerId) {
        const manager = await prisma.manager.findUnique({
          where: { id: payload.managerId },
          select: { id: true, branchId: true, role: true, isActive: true },
        });
        if (!manager || !manager.isActive) {
          return next(new Error("Unauthorized: manager not found or deactivated"));
        }
        socket.data.principal = {
          type: "manager",
          id: manager.id,
          branchId: manager.branchId,
          role: manager.role,
        } satisfies ManagerPrincipal;
        return next();
      }

      if (payload.customerId) {
        const customer = await prisma.customer.findUnique({
          where: { id: payload.customerId },
          select: { id: true, branchId: true },
        });
        if (!customer) {
          return next(new Error("Unauthorized: customer not found"));
        }
        socket.data.principal = {
          type: "customer",
          id: customer.id,
          branchId: customer.branchId,
        } satisfies CustomerPrincipal;
        return next();
      }

      next(new Error("Unauthorized: invalid token"));
    } catch {
      next(new Error("Unauthorized: invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const principal = socket.data.principal as Principal;

    if (principal.type === "manager") {
      socket.join(ROOM_MANAGERS);
      if (principal.role === "Admin") {
        socket.join(ROOM_ADMINS);
      }
      socket.join(branchRoom(principal.branchId));

      console.log(`🔗 Manager socket connected: ${principal.id} (${principal.role})`);
      socket.emit("connected", {
        message: "Live monitoring stream connected",
        role: principal.role,
        branchId: principal.branchId,
      });
    } else {
      socket.join(customerRoom(principal.id));

      console.log(`🔗 Customer socket connected: ${principal.id}`);
      socket.emit("connected", {
        message: "Notifications stream connected",
        customerId: principal.id,
      });
    }

    socket.on("disconnect", (reason) => {
      console.log(`🔌 ${principal.type} socket disconnected: ${principal.id} (${reason})`);
    });
  });

  registerIo(io);
  return io;
}
