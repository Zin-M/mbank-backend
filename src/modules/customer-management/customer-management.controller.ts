import type { Request, Response, NextFunction } from "express";
import { CustomerManagementService } from "./customer-management.service.js";
import { successResponse } from "../../utils/api-response.js";

export class CustomerManagementController {
  private service: CustomerManagementService;

  constructor() {
    this.service = new CustomerManagementService();
  }

  listCustomers = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listCustomers(
        req.manager!.managerId,
        req.query,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getCustomer = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getCustomer(
        req.manager!.managerId,
        req.params.customerId as string,
      );
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  updateCustomer = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.updateCustomer(
        req.manager!.managerId,
        req.params.customerId as string,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "Customer updated successfully"));
    } catch (error) {
      next(error);
    }
  };

  updateCustomerStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.updateCustomerStatus(
        req.manager!.managerId,
        req.params.customerId as string,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "Customer status updated successfully"));
    } catch (error) {
      next(error);
    }
  };

  approveCustomer = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.approveCustomer(
        req.manager!.managerId,
        req.params.customerId as string,
        req.ip,
      );
      res.json(successResponse(result, "Customer approved successfully"));
    } catch (error) {
      next(error);
    }
  };

  rejectCustomer = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.rejectCustomer(
        req.manager!.managerId,
        req.params.customerId as string,
        req.ip,
      );
      res.json(successResponse(result, "Customer rejected successfully"));
    } catch (error) {
      next(error);
    }
  };

  freezeAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.freezeAccount(
        req.manager!.managerId,
        req.params.customerId as string,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "Account frozen successfully"));
    } catch (error) {
      next(error);
    }
  };

  unfreezeAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.unfreezeAccount(
        req.manager!.managerId,
        req.params.customerId as string,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "Account unfrozen successfully"));
    } catch (error) {
      next(error);
    }
  };

  overrideTier = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.overrideTier(
        req.manager!.managerId,
        req.params.customerId as string,
        req.body,
        req.ip,
      );
      res.json(successResponse(result, "Customer tier overridden successfully"));
    } catch (error) {
      next(error);
    }
  };

  deleteCustomer = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.deleteCustomer(
        req.manager!.managerId,
        req.params.customerId as string,
        req.ip,
      );
      res.json(successResponse(result, "Customer deleted successfully"));
    } catch (error) {
      next(error);
    }
  };
}
