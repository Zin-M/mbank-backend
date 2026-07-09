import type { Request, Response, NextFunction } from "express";
import { AuditService } from "./audit.service.js";
import { successResponse } from "../../utils/api-response.js";

export class AuditController {
  private service: AuditService;

  constructor() {
    this.service = new AuditService();
  }

  listAuditLogs = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listAuditLogs(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };
}
