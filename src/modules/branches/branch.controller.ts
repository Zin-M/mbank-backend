import type { Request, Response, NextFunction } from "express";
import { BranchService } from "./branch.service.js";
import { successResponse } from "../../utils/api-response.js";

export class BranchController {
  private service: BranchService;

  constructor() {
    this.service = new BranchService();
  }

  listBranches = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listBranches(
        req.manager!.managerId,
        req.query,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  // Public (unauthenticated) — used by the customer registration branch picker.
  listPublicBranches = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listPublicBranches();
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getBranch = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getBranch(
        req.manager!.managerId,
        req.params.branchId as string,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  createBranch = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.createBranch(
        req.manager!.managerId,
        req.body,
        req.ip,
      );
      res.status(201).json(successResponse(result, "Branch created successfully"));
    } catch (error) {
      next(error);
    }
  };

  updateBranch = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.updateBranch(
        req.manager!.managerId,
        req.params.branchId as string,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "Branch updated successfully"));
    } catch (error) {
      next(error);
    }
  };

  deleteBranch = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.deleteBranch(
        req.manager!.managerId,
        req.params.branchId as string,
        req.ip,
      );
      res.json(successResponse(result, "Branch deleted successfully"));
    } catch (error) {
      next(error);
    }
  };
}
