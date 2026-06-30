import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import config from "./config/index.js";
import { registerUserSocketHandler } from "./modules/user/user.socket-handler.js";

/**
 * Create and attach a Socket.IO server to the given HTTP server.
 *
 * @returns The configured Socket.IO `Server` instance.
 */
export function initializeSocket(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: config.CORS_ORIGIN,
    },
  });

  io.on("connection", (socket) => {
    console.log(`🔗 Socket connected: ${socket.id}`);

    // Register module-level socket handlers
    registerUserSocketHandler(io, socket);

    socket.on("disconnect", (reason) => {
      console.log(`🔌 Socket disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
}
