import type { Request, Response, NextFunction } from "express";
import { AlertService } from "./alert.service.js";
import { successResponse } from "../../utils/api-response.js";

export class AlertController {
  private service: AlertService;

  constructor() {
    this.service = new AlertService();
  }

  listAlerts = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listAlerts(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getAlert = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getAlert(req.manager!.managerId, req.params.alertId as string);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  resolveAlert = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.resolveAlert(
        req.manager!.managerId,
        req.params.alertId as string,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "Alert resolved"));
    } catch (error) {
      next(error);
    }
  };
}
