import type { Request, Response, NextFunction } from "express";
import { MonitoringService } from "./monitoring.service.js";
import { successResponse } from "../../utils/api-response.js";

export class MonitoringController {
  private service: MonitoringService;

  constructor() {
    this.service = new MonitoringService();
  }

  getStats = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getStats(req.manager!.managerId);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getRecentTransactions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = Number.parseInt((req.query.limit as string) ?? "10", 10) || 10;
      const result = await this.service.getRecentTransactions(req.manager!.managerId, limit);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getHealth = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getHealth(req.manager!.managerId);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };
}
