import type { Request, Response, NextFunction } from "express";
import { JobsService } from "./jobs.service.js";
import { successResponse } from "../../utils/api-response.js";

export class JobsController {
  private service: JobsService;

  constructor() {
    this.service = new JobsService();
  }

  runTierEvaluation = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.triggerTierEvaluation(req.manager!.managerId);
      res.status(202).json(successResponse(result, "Tier evaluation enqueued"));
    } catch (error) {
      next(error);
    }
  };

  getTierEvaluationJob = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getTierEvaluationJob(req.params.jobId as string);
      res.json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };
}
