import prisma from "../../prisma/client.js";
import type { ManagerRole, Prisma } from "../../generated/prisma/client.js";

export class ManagerRepository {
  private readonly publicSelect = {
    id: true,
    branchId: true,
    role: true,
    fullName: true,
    email: true,
    isActive: true,
    createdAt: true,
  } as const;

  async create(data: {
    branchId: string;
    role: ManagerRole;
    fullName: string;
    email: string;
    passwordHash: string;
  }) {
    return prisma.manager.create({ data });
  }

  async findByEmail(email: string) {
    return prisma.manager.findFirst({
      where: {
        email: {
          equals: email,
          mode: "insensitive",
        },
      },
    });
  }

  async findById(id: string) {
    return prisma.manager.findUnique({ where: { id } });
  }

  async listManagers(
    where: Prisma.ManagerWhereInput,
    page: number,
    limit: number,
  ) {
    const skip = (page - 1) * limit;

    const [managers, total] = await prisma.$transaction([
      prisma.manager.findMany({
        where,
        select: this.publicSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.manager.count({ where }),
    ]);

    return { managers, total };
  }

  async findPublicById(id: string) {
    return prisma.manager.findUnique({
      where: { id },
      select: this.publicSelect,
    });
  }

  async branchExists(branchId: string) {
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true },
    });

    return Boolean(branch);
  }

  async updateManager(
    id: string,
    data: {
      branchId?: string;
      role?: ManagerRole;
      fullName?: string;
      email?: string;
      passwordHash?: string;
      isActive?: boolean;
    },
  ) {
    return prisma.manager.update({
      where: { id },
      data,
      select: this.publicSelect,
    });
  }

  async deleteManager(id: string) {
    return prisma.manager.delete({
      where: { id },
      select: this.publicSelect,
    });
  }

  async updateProfile(
    id: string,
    data: { fullName?: string; passwordHash?: string },
  ) {
    return prisma.manager.update({ where: { id }, data });
  }
}
