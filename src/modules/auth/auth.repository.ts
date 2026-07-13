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

  async updatePassword(id: string, passwordHash: string) {
    return prisma.customer.update({ where: { id }, data: { passwordHash } });
  }
}

export class OtpRepository {
  async create(data: { customerId: string; code: string; expiresAt: Date }) {
    return prisma.otp.create({ data });
  }

  // Registration OTPs only — step-up (transaction) OTPs live in
  // modules/transactions/step-up-auth.service.ts and must never satisfy
  // account-verification checks (or vice versa).
  async findLatestByCustomerId(customerId: string) {
    return prisma.otp.findFirst({
      where: { customerId, purpose: "Registration", isUsed: false },
      orderBy: { createdAt: "desc" },
    });
  }

  async markAsUsed(id: string) {
    return prisma.otp.update({ where: { id }, data: { isUsed: true } });
  }

  async invalidateAll(customerId: string) {
    return prisma.otp.updateMany({
      where: { customerId, purpose: "Registration", isUsed: false },
      data: { isUsed: true },
    });
  }

  // ─── Password-reset OTPs ─────────────────────────────
  // A separate purpose so a reset code can never satisfy an account-verification
  // or step-up check (or vice versa).

  async createReset(data: { customerId: string; code: string; expiresAt: Date }) {
    return prisma.otp.create({ data: { ...data, purpose: "PasswordReset" } });
  }

  async findLatestResetByCustomerId(customerId: string) {
    return prisma.otp.findFirst({
      where: { customerId, purpose: "PasswordReset", isUsed: false },
      orderBy: { createdAt: "desc" },
    });
  }

  async invalidateAllReset(customerId: string) {
    return prisma.otp.updateMany({
      where: { customerId, purpose: "PasswordReset", isUsed: false },
      data: { isUsed: true },
    });
  }
}
