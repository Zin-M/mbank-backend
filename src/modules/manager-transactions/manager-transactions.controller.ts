import type { Request, Response, NextFunction } from "express";
import { ManagerTransactionsService } from "./manager-transactions.service.js";
import { successResponse } from "../../utils/api-response.js";

export class ManagerTransactionsController {
  private service: ManagerTransactionsService;

  constructor() {
    this.service = new ManagerTransactionsService();
  }

  listTransactions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listTransactions(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getTransaction = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getTransaction(
        req.manager!.managerId,
        req.params.transactionId as string,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  rollbackTransaction = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.rollbackTransaction(
        req.manager!.managerId,
        req.params.transactionId as string,
        req.ip,
      );
      res.json(successResponse(result, "Transaction rolled back successfully"));
    } catch (error) {
      next(error);
    }
  };
}
