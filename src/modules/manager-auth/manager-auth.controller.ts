import type { Request, Response, NextFunction } from "express";
import { ManagerAuthService } from "./manager-auth.service.js";
import { successResponse } from "../../utils/api-response.js";

export class ManagerAuthController {
  private service: ManagerAuthService;

  constructor() {
    this.service = new ManagerAuthService();
  }

  login = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.login(req.body);
      res.json(successResponse(result, "Logged in successfully"));
    } catch (error) {
      next(error);
    }
  };

  refreshToken = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.refreshToken(req.body);
      res.json(successResponse(result, "Token refreshed successfully"));
    } catch (error) {
      next(error);
    }
  };

  createManager = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.createManager(req.body, req.manager!.managerId, req.ip);
      res.status(201).json(successResponse(result, "Manager created successfully"));
    } catch (error) {
      next(error);
    }
  };

  listManagers = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listManagers(req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  updateManager = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.updateManager(
        req.manager!.managerId,
        req.params.managerId as string,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "Manager updated successfully"));
    } catch (error) {
      next(error);
    }
  };

  deleteManager = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.deleteManager(
        req.manager!.managerId,
        req.params.managerId as string,
        req.ip,
      );
      res.json(successResponse(result, "Manager deleted successfully"));
    } catch (error) {
      next(error);
    }
  };

  getProfile = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getProfile(req.manager!.managerId);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  updateProfile = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.updateProfile(
        req.manager!.managerId,
        req.body,
      );
      res.json(successResponse(result, "Profile updated successfully"));
    } catch (error) {
      next(error);
    }
  };
}
