import type { Request, Response, NextFunction } from "express";
import { SupportService } from "./support.service.js";
import { successResponse } from "../../utils/api-response.js";

export class SupportController {
  private service: SupportService;

  constructor() {
    this.service = new SupportService();
  }

  // ─── Customer handlers ─────────────────────────────

  createTicket = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.createTicket(req.customer!.customerId, req.body);
      res.status(201).json(successResponse(result, "Support ticket created"));
    } catch (error) {
      next(error);
    }
  };

  listMyTickets = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listMyTickets(req.customer!.customerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getMyTicket = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getMyTicket(req.customer!.customerId, req.params.ticketId as string);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  replyToMyTicket = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.replyToMyTicket(
        req.customer!.customerId,
        req.params.ticketId as string,
        req.body,
      );
      res.status(201).json(successResponse(result, "Reply sent"));
    } catch (error) {
      next(error);
    }
  };

  // ─── Manager handlers ──────────────────────────────

  listTickets = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.listTickets(req.manager!.managerId, req.query);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  getTicket = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getTicket(req.manager!.managerId, req.params.ticketId as string);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  replyToTicket = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.replyToTicket(
        req.manager!.managerId,
        req.params.ticketId as string,
        req.body,
      );
      res.status(201).json(successResponse(result, "Reply sent"));
    } catch (error) {
      next(error);
    }
  };

  updateTicket = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.updateTicket(
        req.manager!.managerId,
        req.params.ticketId as string,
        req.body,
      );
      res.json(successResponse(result, "Ticket updated"));
    } catch (error) {
      next(error);
    }
  };
}
