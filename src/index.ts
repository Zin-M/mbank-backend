import { createServer } from "http";
import app from "./app.js";
import { initializeSocket } from "./socket.js";
import config from "./config/index.js";

// Create HTTP server from Express app (required for Socket.IO)
const httpServer = createServer(app);

// Initialize Socket.IO
const io = initializeSocket(httpServer);

// Start the server
httpServer.listen(config.PORT, () => {
  console.log(`🚀 Server is running at http://localhost:${config.PORT}`);
  console.log(`📚 Swagger docs at http://localhost:${config.PORT}/api-docs`);
  console.log(`🔌 Socket.IO is ready for connections`);
  console.log(`🌍 Environment: ${config.NODE_ENV}`);
});

// Export for potential use in tests
export { httpServer, io };
