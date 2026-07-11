import { Router } from "express";
import { MonitoringController } from "./monitoring.controller.js";
import chartsRoutes from "./monitoring.charts.routes.js";
import { authenticateManager, authorizeRoles } from "../../middlewares/auth.js";

const router = Router();
const controller = new MonitoringController();

router.use(authenticateManager, authorizeRoles("Admin", "Branch_Manager"));

// Aggregated chart data (see monitoring.charts.routes.ts) — inherits the auth above.
router.use("/charts", chartsRoutes);

/**
 * @openapi
 * tags:
 *   - name: Monitoring Dashboard
 *     description: |
 *       Real-time monitoring for managers. REST endpoints below serve the initial
 *       dashboard load; live updates are pushed over **Socket.IO** (not shown in
 *       Swagger — see the "Real-Time Socket.IO Events" description on GET /api/manager/dashboard/stats).
 */

/**
 * @openapi
 * /api/manager/dashboard/stats:
 *   get:
 *     tags:
 *       - Monitoring Dashboard
 *     summary: Aggregate dashboard statistics (branch-scoped)
 *     description: |
 *       Returns live counts for the manager's scope (Admins see all branches,
 *       Branch Managers see only their own branch): customers by status, account
 *       totals/frozen, and today's transaction volume/status breakdown.
 *
 *       ---
 *       ### Real-Time Socket.IO Events (NOT testable in Swagger)
 *       Swagger/OpenAPI only documents HTTP. The live stream uses Socket.IO —
 *       connect a client with a **manager access token**:
 *       ```js
 *       const socket = io("http://localhost:3000", { auth: { token: MANAGER_ACCESS_TOKEN } });
 *       socket.on("connected", (d) => console.log(d));
 *       socket.on("transaction:new", (e) => { ... });        // every deposit/withdraw/transfer
 *       socket.on("transaction:rolledback", (e) => { ... }); // manager rollback
 *       socket.on("alert:new", (e) => { ... });              // high-value / suspicious
 *       ```
 *       Events are branch-scoped server-side. Open `/monitor` in a browser for a live test page.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard statistics
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/stats", controller.getStats);

/**
 * @openapi
 * /api/manager/dashboard/recent-transactions:
 *   get:
 *     tags:
 *       - Monitoring Dashboard
 *     summary: Recent transactions for initial dashboard load (branch-scoped)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *     responses:
 *       200:
 *         description: Recent transactions
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/recent-transactions", controller.getRecentTransactions);

/**
 * @openapi
 * /api/manager/dashboard/health:
 *   get:
 *     tags:
 *       - Monitoring Dashboard
 *     summary: System health snapshot
 *     description: Maintenance mode, connected manager sockets, uptime, and server time.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: System health
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
router.get("/health", controller.getHealth);

export default router;
