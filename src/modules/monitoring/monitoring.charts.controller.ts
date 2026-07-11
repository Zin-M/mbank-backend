import type { Request, Response, NextFunction } from "express";
import { MonitoringChartsService } from "./monitoring.charts.service.js";
import { successResponse } from "../../utils/api-response.js";

export class MonitoringChartsController {
  private service: MonitoringChartsService;

  constructor() {
    this.service = new MonitoringChartsService();
  }

  transactionVolumeTrend = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.transactionVolumeTrend(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  transactionMix = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.transactionMix(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  customerGrowth = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.customerGrowth(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  alertsSummary = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.alertsSummary(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  tierDistribution = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.tierDistribution(req.manager!.managerId);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  branchComparison = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.branchComparison(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };
}
