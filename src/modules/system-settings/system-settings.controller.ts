import type { Request, Response, NextFunction } from "express";
import { SystemSettingsService } from "./system-settings.service.js";
import { successResponse } from "../../utils/api-response.js";

export class SystemSettingsController {
  private service: SystemSettingsService;

  constructor() {
    this.service = new SystemSettingsService();
  }

  getSettings = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getSettings();
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  updateSettings = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.updateSettings(
        req.manager!.managerId,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "System settings updated successfully"));
    } catch (error) {
      next(error);
    }
  };
}
