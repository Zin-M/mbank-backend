import type { Request, Response, NextFunction } from "express";
import { AuthService } from "./auth.service.js";
import { successResponse } from "../../utils/api-response.js";

export class AuthController {
  private service: AuthService;

  constructor() {
    this.service = new AuthService();
  }

  register = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.register(req.body);
      res.status(201).json(successResponse(result, result.message));
    } catch (error) {
      next(error);
    }
  };

  verifyOtp = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.verifyOtp(req.body);
      res.json(successResponse(result, result.message));
    } catch (error) {
      next(error);
    }
  };

  resendOtp = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.resendOtp(req.body);
      res.json(successResponse(result, result.message));
    } catch (error) {
      next(error);
    }
  };

  forgotPassword = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.forgotPassword(req.body);
      res.json(successResponse(result, result.message));
    } catch (error) {
      next(error);
    }
  };

  resetPassword = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.resetPassword(req.body);
      res.json(successResponse(result, result.message));
    } catch (error) {
      next(error);
    }
  };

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
}
