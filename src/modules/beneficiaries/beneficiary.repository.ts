import prisma from "../../prisma/client.js";

export class BeneficiaryRepository {
  // Target account details are resolved live (not stored on the beneficiary),
  // so a renamed holder or changed status always shows current data.
  private readonly beneficiarySelect = {
    id: true,
    nickname: true,
    createdAt: true,
    account: {
      select: {
        accountNumber: true,
        customer: { select: { fullName: true, status: true } },
      },
    },
  } as const;

  async listByCustomer(customerId: string) {
    return prisma.beneficiary.findMany({
      where: { customerId },
      select: this.beneficiarySelect,
      orderBy: { createdAt: "desc" },
    });
  }

  /** Scoped to the owner so customers can only ever touch their own rows. */
  async findByIdForCustomer(beneficiaryId: string, customerId: string) {
    return prisma.beneficiary.findFirst({
      where: { id: beneficiaryId, customerId },
      select: this.beneficiarySelect,
    });
  }

  async findByAccountForCustomer(customerId: string, accountId: string) {
    return prisma.beneficiary.findUnique({
      where: { customerId_accountId: { customerId, accountId } },
      select: { id: true },
    });
  }

  async create(data: { customerId: string; accountId: string; nickname: string }) {
    return prisma.beneficiary.create({
      data,
      select: this.beneficiarySelect,
    });
  }

  async updateNickname(beneficiaryId: string, nickname: string) {
    return prisma.beneficiary.update({
      where: { id: beneficiaryId },
      data: { nickname },
      select: this.beneficiarySelect,
    });
  }

  async delete(beneficiaryId: string) {
    return prisma.beneficiary.delete({ where: { id: beneficiaryId } });
  }
}
