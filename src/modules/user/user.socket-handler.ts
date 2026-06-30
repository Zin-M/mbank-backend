import type { Server, Socket } from "socket.io";
import { UserService } from "./user.service.js";

/**
 * Register Socket.IO event handlers for User operations.
 * Uses the same UserService as the REST controllers,
 * ensuring consistent business logic across both transports.
 */
export function registerUserSocketHandler(io: Server, socket: Socket) {
  const service = new UserService();

  /**
   * List all users
   * Event: user:list
   * Response: user:list:response
   */
  socket.on("user:list", async (data?: { page?: number; limit?: number }) => {
    try {
      const page = data?.page || 1;
      const limit = data?.limit || 50;
      const result = await service.getAllUsers(page, limit);
      socket.emit("user:list:response", { success: true, data: result });
    } catch (error) {
      socket.emit("error", {
        event: "user:list",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  /**
   * Get a single user by ID
   * Event: user:get
   * Response: user:get:response
   */
  socket.on("user:get", async (data: { id: string }) => {
    try {
      const user = await service.getUserById(data.id);
      socket.emit("user:get:response", { success: true, data: user });
    } catch (error) {
      socket.emit("error", {
        event: "user:get",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  /**
   * Create a new user
   * Event: user:create
   * Response: user:create:response (to sender)
   * Broadcast: user:created (to all other clients)
   */
  socket.on("user:create", async (data: { email: string; name: string; phone?: string }) => {
    try {
      const user = await service.createUser(data);
      socket.emit("user:create:response", { success: true, data: user });
      socket.broadcast.emit("user:created", user);
    } catch (error) {
      socket.emit("error", {
        event: "user:create",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  /**
   * Update an existing user
   * Event: user:update
   * Response: user:update:response (to sender)
   * Broadcast: user:updated (to all other clients)
   */
  socket.on("user:update", async (data: { id: string; email?: string; name?: string; phone?: string }) => {
    try {
      const { id, ...updateData } = data;
      const user = await service.updateUser(id, updateData);
      socket.emit("user:update:response", { success: true, data: user });
      socket.broadcast.emit("user:updated", user);
    } catch (error) {
      socket.emit("error", {
        event: "user:update",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  /**
   * Delete a user
   * Event: user:delete
   * Response: user:delete:response (to sender)
   * Broadcast: user:deleted (to all other clients)
   */
  socket.on("user:delete", async (data: { id: string }) => {
    try {
      await service.deleteUser(data.id);
      socket.emit("user:delete:response", { success: true, data: { id: data.id } });
      socket.broadcast.emit("user:deleted", { id: data.id });
    } catch (error) {
      socket.emit("error", {
        event: "user:delete",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });
}
