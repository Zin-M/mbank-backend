import cors from "cors";
import express from "express";
import config from "./config/index.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { requestGuard } from "./middlewares/request-guard.js";
import { securityHeaders } from "./middlewares/security.js";
import accountTierRoutes from "./modules/account-tiers/account-tier.routes.js";
import alertRoutes from "./modules/alerts/alert.routes.js";
import auditRoutes from "./modules/audit/audit.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import beneficiaryRoutes from "./modules/beneficiaries/beneficiary.routes.js";
import branchRoutes from "./modules/branches/branch.routes.js";
import branchPublicRoutes from "./modules/branches/branch.public.routes.js";
import customerManagementRoutes from "./modules/customer-management/customer-management.routes.js";
import jobsRoutes from "./modules/jobs/jobs.routes.js";
import managerAuthRoutes from "./modules/manager-auth/manager-auth.routes.js";
import managerTransactionsRoutes from "./modules/manager-transactions/manager-transactions.routes.js";
import monitoringRoutes from "./modules/monitoring/monitoring.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";
import notificationManagerRoutes from "./modules/notifications/notification.manager.routes.js";
import reportsCustomerRoutes from "./modules/reports/reports.customer.routes.js";
import reportsManagerRoutes from "./modules/reports/reports.manager.routes.js";
import supportRoutes from "./modules/support/support.routes.js";
import supportManagerRoutes from "./modules/support/support.manager.routes.js";
import systemSettingsRoutes from "./modules/system-settings/system-settings.routes.js";
import systemStatusPublicRoutes from "./modules/system-settings/system-settings.public.routes.js";
import transactionsRoutes from "./modules/transactions/transactions.routes.js";
import { monitorPageHtml } from "./realtime/monitor-page.js";
import { buildBullBoardRouter, bullBoardBasicAuth, BULL_BOARD_PATH } from "./queue/bull-board.js";
import { setupSwagger } from "./swagger/index.js";

/**
 * Create and configure the Express application.
 */
const app = express();

// Behind a reverse proxy (nginx/load balancer): trust X-Forwarded-* so the
// real client IP is used for rate limiting and logging. Configurable via TRUST_PROXY.
app.set("trust proxy", config.TRUST_PROXY);

// --------------- Global Middleware ---------------
app.use(securityHeaders);
app.use(cors({ origin: config.CORS_ORIGIN }));
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(requestGuard);

// --------------- API Documentation ---------------
setupSwagger(app);

// --------------- Routes --------------------------
app.use("/api/auth", authRoutes);
app.use("/api/manager", managerAuthRoutes);
app.use("/api/manager/branches", branchRoutes);
app.use("/api/manager/account-tiers", accountTierRoutes);
app.use("/api/manager/customers", customerManagementRoutes);
app.use("/api/manager/system-settings", systemSettingsRoutes);
app.use("/api/manager/transactions", managerTransactionsRoutes);
app.use("/api/manager/dashboard", monitoringRoutes);
app.use("/api/manager/audit-logs", auditRoutes);
app.use("/api/manager/alerts", alertRoutes);
app.use("/api/manager/jobs", jobsRoutes);
app.use("/api/manager/support", supportManagerRoutes);
app.use("/api/manager/reports", reportsManagerRoutes);
app.use("/api/manager/notifications", notificationManagerRoutes);
app.use("/api/status", systemStatusPublicRoutes);
app.use("/api/branches", branchPublicRoutes);
app.use("/api/beneficiaries", beneficiaryRoutes);
app.use("/api/transactions", transactionsRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/reports", reportsCustomerRoutes);
app.use("/api/notifications", notificationRoutes);

// --------------- Background Job Dashboard --------
// Bull-Board UI (HTTP Basic Auth). Track queues at /admin/queues.
app.use(BULL_BOARD_PATH, bullBoardBasicAuth, buildBullBoardRouter());

// --------------- Live Monitoring Test Page -------
app.get("/monitor", (_req, res) => {
  res.type("html").send(monitorPageHtml);
});

// --------------- Error Handling (must be last) ---
app.use(errorHandler);

export default app;
