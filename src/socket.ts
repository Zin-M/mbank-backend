import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import config from "./config/index.js";
import { verifyManagerAccessToken } from "./utils/jwt.js";
import prisma from "./prisma/client.js";
import {
  registerIo,
  ROOM_ADMINS,
  ROOM_MANAGERS,
  branchRoom,
} from "./realtime/monitor.js";

/**
 * Create and attach a Socket.IO server to the given HTTP server.
 *
 * Only authenticated managers may connect. The client must pass a manager
 * access token in the handshake auth payload:
 *
 *   io(url, { auth: { token: "<managerAccessToken>" } })
 *
 * On connect, the manager is placed into rooms so the monitoring hub can
 * push branch-scoped live events (see `src/realtime/monitor.ts`).
 *
 * @returns The configured Socket.IO `Server` instance.
 */
export function initializeSocket(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: config.CORS_ORIGIN,
    },
  });

  // ─── Authentication handshake (managers only) ───
  io.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        (socket.handshake.headers.authorization?.replace("Bearer ", ""));

      if (!token) {
        return next(new Error("Unauthorized: missing token"));
      }

      const payload = verifyManagerAccessToken(token);
      if (!payload?.role) {
        return next(new Error("Unauthorized: manager token required"));
      }

      const manager = await prisma.manager.findUnique({
        where: { id: payload.managerId },
        select: { id: true, branchId: true, role: true, isActive: true },
      });

      if (!manager || !manager.isActive) {
        return next(new Error("Unauthorized: manager not found or deactivated"));
      }

      socket.data.manager = manager;
      next();
    } catch {
      next(new Error("Unauthorized: invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const manager = socket.data.manager as {
      id: string;
      branchId: string;
      role: string;
    };

    socket.join(ROOM_MANAGERS);
    if (manager.role === "Admin") {
      socket.join(ROOM_ADMINS);
    }
    socket.join(branchRoom(manager.branchId));

    console.log(`🔗 Manager socket connected: ${manager.id} (${manager.role})`);

    socket.emit("connected", {
      message: "Live monitoring stream connected",
      role: manager.role,
      branchId: manager.branchId,
    });

    socket.on("disconnect", (reason) => {
      console.log(`🔌 Manager socket disconnected: ${manager.id} (${reason})`);
    });
  });

  registerIo(io);
  return io;
}
