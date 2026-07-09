import prisma from "../../prisma/client.js";
import type { Prisma } from "../../generated/prisma/client.js";

export class CustomerManagementRepository {
  private readonly customerSelect = {
    id: true,
    branchId: true,
    tierId: true,
    fullName: true,
    email: true,
    status: true,
    approvedBy: true,
    createdAt: true,
    branch: {
      select: {
        id: true,
        name: true,
      },
    },
    tier: {
      select: {
        id: true,
        name: true,
      },
    },
  } as const;

  async findManagerById(managerId: string) {
    return prisma.manager.findUnique({
      where: { id: managerId },
      select: {
        id: true,
        branchId: true,
        role: true,
        isActive: true,
      },
    });
  }

  async listCustomers(
    where: Prisma.CustomerWhereInput,
    page: number,
    limit: number,
  ) {
    const skip = (page - 1) * limit;

    const [customers, total] = await prisma.$transaction([
      prisma.customer.findMany({
        where,
        select: this.customerSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.customer.count({ where }),
    ]);

    return { customers, total };
  }

  async findCustomerById(customerId: string) {
    return prisma.customer.findUnique({
      where: { id: customerId },
      select: this.customerSelect,
    });
  }

  async findCustomerByEmail(email: string) {
    return prisma.customer.findFirst({
      where: {
        email: {
          equals: email,
          mode: "insensitive",
        },
      },
      select: { id: true },
    });
  }

  async branchExists(branchId: string) {
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true },
    });

    return Boolean(branch);
  }

  async tierExists(tierId: string) {
    const tier = await prisma.accountTier.findUnique({
      where: { id: tierId },
      select: { id: true },
    });

    return Boolean(tier);
  }

  async updateCustomer(customerId: string, data: Prisma.CustomerUncheckedUpdateInput) {
    return prisma.customer.update({
      where: { id: customerId },
      data,
      select: this.customerSelect,
    });
  }

  async deleteCustomer(customerId: string) {
    return prisma.customer.delete({
      where: { id: customerId },
      select: this.customerSelect,
    });
  }
}
