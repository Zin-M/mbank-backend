import { createServer } from "http";
import app from "./app.js";
import { initializeSocket } from "./socket.js";
import config from "./config/index.js";
import {
  startTierEvaluationWorker,
  scheduleTierEvaluation,
  closeTierEvaluation,
} from "./jobs/tier-evaluation/tier-evaluation.queue.js";

// Create HTTP server from Express app (required for Socket.IO)
const httpServer = createServer(app);

// Initialize Socket.IO
const io = initializeSocket(httpServer);

// Start the background-job worker + register the daily tier-evaluation schedule.
startTierEvaluationWorker();
scheduleTierEvaluation().catch((err) => {
  console.error("❌ Failed to schedule tier evaluation:", err.message);
});

// Start the server
httpServer.listen(config.PORT, () => {
  console.log(`🚀 Server is running at http://localhost:${config.PORT}`);
  console.log(`📚 Swagger docs at http://localhost:${config.PORT}/api-docs`);
  console.log(`🔌 Socket.IO is ready for connections`);
  console.log(`📊 Bull-Board dashboard at http://localhost:${config.PORT}/admin/queues`);
  console.log(`🌍 Environment: ${config.NODE_ENV}`);
});

// Graceful shutdown — drain BullMQ connections before exit.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void closeTierEvaluation();
  });
}

// Export for potential use in tests
export { httpServer, io };
