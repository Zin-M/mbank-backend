import type { Request, Response, NextFunction } from "express";
import { TransactionsService } from "./transactions.service.js";
import { successResponse } from "../../utils/api-response.js";

export class TransactionsController {
  private service: TransactionsService;

  constructor() {
    this.service = new TransactionsService();
  }

  deposit = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.deposit(
        req.customer!.customerId,
        req.body,
        req.headers["idempotency-key"],
      );
      res
        .status(result.replayed ? 200 : 201)
        .json(successResponse(result, result.replayed ? "Deposit already processed" : "Deposit successful"));
    } catch (error) {
      next(error);
    }
  };

  withdraw = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.withdraw(
        req.customer!.customerId,
        req.body,
        req.headers["idempotency-key"],
      );
      res
        .status(result.replayed ? 200 : 201)
        .json(
          successResponse(result, result.replayed ? "Withdrawal already processed" : "Withdrawal successful"),
        );
    } catch (error) {
      next(error);
    }
  };

  transfer = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.transfer(
        req.customer!.customerId,
        req.body,
        req.headers["idempotency-key"],
      );
      res
        .status(result.replayed ? 200 : 201)
        .json(successResponse(result, result.replayed ? "Transfer already processed" : "Transfer successful"));
    } catch (error) {
      next(error);
    }
  };

  getMyAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getMyAccount(req.customer!.customerId);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getMySettings = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getMySettings(req.customer!.customerId);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  listTransactions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listTransactions(req.customer!.customerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getTransaction = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getTransaction(
        req.customer!.customerId,
        req.params.transactionId as string,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };
}
