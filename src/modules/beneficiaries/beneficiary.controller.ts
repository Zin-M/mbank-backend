import type { Request, Response, NextFunction } from "express";
import { BeneficiaryService } from "./beneficiary.service.js";
import { successResponse } from "../../utils/api-response.js";

export class BeneficiaryController {
  private service: BeneficiaryService;

  constructor() {
    this.service = new BeneficiaryService();
  }

  list = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.list(req.customer!.customerId);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.create(req.customer!.customerId, req.body);
      res.status(201).json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  updateNickname = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.updateNickname(
        req.customer!.customerId,
        req.params.beneficiaryId as string,
        req.body,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.remove(
        req.customer!.customerId,
        req.params.beneficiaryId as string,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };
}
