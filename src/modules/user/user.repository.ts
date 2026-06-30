import prisma from "../../prisma/client.js";
import type { CreateUserInput, UpdateUserInput } from "./user.schema.js";

/**
 * UserRepository — Data-access layer for the User entity.
 *
 * Every method maps to a single Prisma operation (or a small
 * transaction). Business logic belongs in UserService, not here.
 */
export class UserRepository {
  /**
   * Return a page of users together with the total count.
   */
  async findAll(skip?: number, take?: number) {
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.user.count(),
    ]);

    return { users, total };
  }

  /**
   * Find a single user by primary key.
   * Returns `null` when no record matches.
   */
  async findById(id: string) {
    return prisma.user.findUnique({ where: { id } });
  }

  /**
   * Find a single user by their unique email address.
   */
  async findByEmail(email: string) {
    return prisma.user.findUnique({ where: { email } });
  }

  /**
   * Insert a new user row.
   */
  async create(data: CreateUserInput) {
    return prisma.user.create({ data });
  }

  /**
   * Patch an existing user by ID.
   */
  async update(id: string, data: UpdateUserInput) {
    return prisma.user.update({ where: { id }, data });
  }

  /**
   * Remove a user by ID.
   */
  async delete(id: string) {
    return prisma.user.delete({ where: { id } });
  }

  /**
   * Count every user in the table.
   */
  async count() {
    return prisma.user.count();
  }
}
