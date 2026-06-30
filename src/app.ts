import cors from "cors";
import express from "express";
import config from "./config/index.js";
import { errorHandler } from "./middlewares/error-handler.js";
import authRoutes from "./modules/auth/auth.routes.js";
import { setupSwagger } from "./swagger/index.js";

/**
 * Create and configure the Express application.
 */
const app = express();

// --------------- Global Middleware ---------------
app.use(cors({ origin: config.CORS_ORIGIN }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --------------- API Documentation ---------------
setupSwagger(app);

// --------------- Routes --------------------------
app.use("/api/auth", authRoutes);

// --------------- Error Handling (must be last) ---
app.use(errorHandler);

export default app;
