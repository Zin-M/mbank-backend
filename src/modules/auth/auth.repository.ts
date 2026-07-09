import prisma from "../../prisma/client.js";
import type { CustomerStatus } from "../../generated/prisma/client.js";

export class CustomerRepository {
  async create(data: { branchId: string; tierId: string; fullName: string; email: string; passwordHash: string }) {
    return prisma.customer.create({ data });
  }

  async findByEmail(email: string) {
    return prisma.customer.findFirst({
      where: {
        email: {
          equals: email,
          mode: "insensitive",
        },
      },
    });
  }

  async findById(id: string) {
    return prisma.customer.findUnique({ where: { id } });
  }

  async updateStatus(id: string, status: CustomerStatus) {
    return prisma.customer.update({ where: { id }, data: { status } });
  }
}

export class OtpRepository {
  async create(data: { customerId: string; code: string; expiresAt: Date }) {
    return prisma.otp.create({ data });
  }

  async findLatestByCustomerId(customerId: string) {
    return prisma.otp.findFirst({
      where: { customerId, isUsed: false },
      orderBy: { createdAt: "desc" },
    });
  }

  async markAsUsed(id: string) {
    return prisma.otp.update({ where: { id }, data: { isUsed: true } });
  }

  async invalidateAll(customerId: string) {
    return prisma.otp.updateMany({
      where: { customerId, isUsed: false },
      data: { isUsed: true },
    });
  }
}
