import type { Request, Response, NextFunction } from "express";
import { ReportsService } from "./reports.service.js";
import type { ReportPayload } from "./reports.service.js";
import { successResponse } from "../../utils/api-response.js";
import { CSV_BOM } from "./reports.csv.js";

export class ReportsController {
  private service: ReportsService;

  constructor() {
    this.service = new ReportsService();
  }

  // ─── Customer ──────────────────────────────────────

  getStatement = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = await this.service.getStatement(req.customer!.customerId, req.query);
      this.send(req, res, payload);
    } catch (error) {
      next(error);
    }
  };

  // ─── Manager ───────────────────────────────────────

  exportAuditLogs = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = await this.service.exportAuditLogs(req.manager!.managerId, req.query);
      this.send(req, res, payload);
    } catch (error) {
      next(error);
    }
  };

  getKycPendingQueue = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = await this.service.getKycPendingQueue(req.manager!.managerId, req.query);
      this.send(req, res, payload);
    } catch (error) {
      next(error);
    }
  };

  getAlertSummary = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = await this.service.getAlertSummary(req.manager!.managerId, req.query);
      this.send(req, res, payload);
    } catch (error) {
      next(error);
    }
  };

  getTierUpgradeSummary = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = await this.service.getTierUpgradeSummary(req.manager!.managerId, req.query);
      this.send(req, res, payload);
    } catch (error) {
      next(error);
    }
  };

  /**
   * Return the report as a downloadable CSV attachment when `?format=csv`, else as
   * a standard JSON API envelope. The `format` field is parsed and defaulted inside
   * the service schema, so we read the raw query flag here only to pick the channel.
   */
  private send(req: Request, res: Response, payload: ReportPayload<unknown>) {
    if (req.query.format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${payload.filenameBase}.csv"`,
      );
      res.send(CSV_BOM + payload.csv);
      return;
    }
    res.json(successResponse(payload.data));
  }
}
