import { UserRepository } from "./user.repository.js";
import { createUserSchema, updateUserSchema } from "./user.schema.js";
import type { CreateUserInput, UpdateUserInput } from "./user.schema.js";
import type { PaginatedResponse } from "../../types/index.js";

/**
 * UserService — Business logic layer
 * Orchestrates validation, business rules, and repository calls.
 * Shared by both REST controllers and Socket handlers.
 */
export class UserService {
  private repository: UserRepository;

  constructor() {
    this.repository = new UserRepository();
  }

  /**
   * Get all users with pagination
   */
  async getAllUsers(page: number = 1, limit: number = 10): Promise<PaginatedResponse<any>> {
    const skip = (page - 1) * limit;
    const { users, total } = await this.repository.findAll(skip, limit);

    return {
      data: users,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get a single user by ID
   * @throws Error if user not found
   */
  async getUserById(id: string) {
    const user = await this.repository.findById(id);

    if (!user) {
      throw new Error(`User with ID "${id}" not found`);
    }

    return user;
  }

  /**
   * Create a new user
   * @throws Error if email already exists
   */
  async createUser(data: CreateUserInput) {
    // Validate input against Zod schema
    const validated = createUserSchema.parse(data);

    // Check email uniqueness
    const existing = await this.repository.findByEmail(validated.email);
    if (existing) {
      throw new Error(`User with email "${validated.email}" already exists`);
    }

    return this.repository.create(validated);
  }

  /**
   * Update an existing user
   * @throws Error if user not found
   */
  async updateUser(id: string, data: UpdateUserInput) {
    // Validate input against Zod schema
    const validated = updateUserSchema.parse(data);

    // Ensure user exists
    await this.getUserById(id);

    // If email is being updated, check uniqueness
    if (validated.email) {
      const existing = await this.repository.findByEmail(validated.email);
      if (existing && existing.id !== id) {
        throw new Error(`User with email "${validated.email}" already exists`);
      }
    }

    return this.repository.update(id, validated);
  }

  /**
   * Delete a user
   * @throws Error if user not found
   */
  async deleteUser(id: string) {
    // Ensure user exists before deleting
    await this.getUserById(id);

    return this.repository.delete(id);
  }
}
