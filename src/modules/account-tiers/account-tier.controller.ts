import type { Request, Response, NextFunction } from "express";
import { AccountTierService } from "./account-tier.service.js";
import { successResponse } from "../../utils/api-response.js";

export class AccountTierController {
  private service: AccountTierService;

  constructor() {
    this.service = new AccountTierService();
  }

  listTiers = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listTiers(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getTier = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getTier(
        req.manager!.managerId,
        req.params.tierId as string,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  createTier = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.createTier(req.manager!.managerId, req.body, req.ip);
      res.status(201).json(successResponse(result, "Account tier created successfully"));
    } catch (error) {
      next(error);
    }
  };

  updateTier = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.updateTier(
        req.manager!.managerId,
        req.params.tierId as string,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "Account tier updated successfully"));
    } catch (error) {
      next(error);
    }
  };

  deleteTier = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.deleteTier(
        req.manager!.managerId,
        req.params.tierId as string,
        req.ip,
      );
      res.json(successResponse(result, "Account tier deleted successfully"));
    } catch (error) {
      next(error);
    }
  };
}
