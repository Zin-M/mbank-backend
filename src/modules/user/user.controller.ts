import type { Request, Response, NextFunction } from "express";
import { UserService } from "./user.service.js";
import { successResponse } from "../../utils/api-response.js";

/**
 * UserController — HTTP request handler layer
 * Parses request data, delegates to service, and sends response.
 * Arrow function properties preserve `this` context when used as route handlers.
 */
export class UserController {
  private service: UserService;

  constructor() {
    this.service = new UserService();
  }

  /**
   * GET /api/users
   * Get all users with optional pagination
   */
  getAll = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;

      const result = await this.service.getAllUsers(page, limit);
      res.json(successResponse(result, "Users retrieved successfully"));
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/users/:id
   * Get a single user by ID
   */
  getById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await this.service.getUserById(req.params.id as string);
      res.json(successResponse(user, "User retrieved successfully"));
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/users
   * Create a new user
   */
  create = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await this.service.createUser(req.body);
      res.status(201).json(successResponse(user, "User created successfully"));
    } catch (error) {
      next(error);
    }
  };

  /**
   * PUT /api/users/:id
   * Update an existing user
   */
  update = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await this.service.updateUser(req.params.id as string, req.body);
      res.json(successResponse(user, "User updated successfully"));
    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/users/:id
   * Delete a user
   */
  delete = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.service.deleteUser(req.params.id as string);
      res.json(successResponse(null, "User deleted successfully"));
    } catch (error) {
      next(error);
    }
  };
}
