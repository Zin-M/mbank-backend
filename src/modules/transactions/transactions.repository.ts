import prisma from "../../prisma/client.js";
import { Prisma } from "../../generated/prisma/client.js";

export class TransactionsRepository {
  async findAccountByCustomerId(customerId: string) {
    return prisma.account.findFirst({
      where: { customerId },
      include: {
        customer: { select: { status: true, fullName: true, email: true, branchId: true } },
      },
    });
  }

  async findAccountByNumber(accountNumber: string) {
    return prisma.account.findUnique({
      where: { accountNumber },
      include: {
        customer: { select: { status: true, fullName: true, branchId: true } },
      },
    });
  }

  async findByIdempotencyKey(accountId: string, idempotencyKey: string) {
    return prisma.transaction.findUnique({
      where: { accountId_idempotencyKey: { accountId, idempotencyKey } },
    });
  }

  async getTierLimits(accountId: string) {
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: {
        customer: {
          select: {
            tier: {
              select: { maxDailyAmount: true, maxDailyCount: true, requiresStepUpAuth: true },
            },
          },
        },
      },
    });

    return account?.customer.tier ?? null;
  }

  /** Account + full tier for the customer's own settings/limits view. */
  async getAccountWithTier(customerId: string) {
    return prisma.account.findFirst({
      where: { customerId },
      select: {
        id: true,
        accountNumber: true,
        balance: true,
        customer: {
          select: {
            status: true,
            tier: {
              select: {
                id: true,
                name: true,
                maxDailyAmount: true,
                maxDailyCount: true,
                requiresStepUpAuth: true,
              },
            },
          },
        },
      },
    });
  }

  async getDailyOutboundStats(accountId: string, since: Date) {
    const result = await prisma.transaction.aggregate({
      where: {
        accountId,
        type: { in: ["Withdrawal", "Transfer_Out"] },
        status: "Completed",
        createdAt: { gte: since },
      },
      _sum: { amount: true },
      _count: true,
    });

    return {
      totalAmount: result._sum.amount ?? new Prisma.Decimal(0),
      count: result._count,
    };
  }

  async deposit(accountId: string, amount: Prisma.Decimal, idempotencyKey: string) {
    return prisma.$transaction(async (tx) => {
      const account = await tx.account.update({
        where: { id: accountId },
        data: { balance: { increment: amount } },
      });

      const transaction = await tx.transaction.create({
        data: {
          accountId,
          type: "Deposit",
          amount,
          status: "Completed",
          idempotencyKey,
        },
      });

      return { account, transaction };
    });
  }

  /** Returns null when the account has insufficient funds. */
  async withdraw(accountId: string, amount: Prisma.Decimal, idempotencyKey: string) {
    return prisma.$transaction(async (tx) => {
      const debited = await tx.account.updateMany({
        where: { id: accountId, balance: { gte: amount } },
        data: { balance: { decrement: amount } },
      });

      if (debited.count === 0) {
        return null;
      }

      const account = await tx.account.findUniqueOrThrow({ where: { id: accountId } });

      const transaction = await tx.transaction.create({
        data: {
          accountId,
          type: "Withdrawal",
          amount,
          status: "Completed",
          idempotencyKey,
        },
      });

      return { account, transaction };
    });
  }

  /** Returns null when the sender account has insufficient funds. */
  async transfer(
    senderAccountId: string,
    receiverAccountId: string,
    amount: Prisma.Decimal,
    idempotencyKey: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const debited = await tx.account.updateMany({
        where: { id: senderAccountId, balance: { gte: amount } },
        data: { balance: { decrement: amount } },
      });

      if (debited.count === 0) {
        return null;
      }

      await tx.account.update({
        where: { id: receiverAccountId },
        data: { balance: { increment: amount } },
      });

      const transaction = await tx.transaction.create({
        data: {
          accountId: senderAccountId,
          type: "Transfer_Out",
          amount,
          status: "Completed",
          idempotencyKey,
        },
      });

      await tx.transaction.create({
        data: {
          accountId: receiverAccountId,
          type: "Transfer_In",
          amount,
          status: "Completed",
          referenceId: transaction.id,
        },
      });

      const senderAccount = await tx.account.findUniqueOrThrow({ where: { id: senderAccountId } });

      return { senderAccount, transaction };
    });
  }

  async listTransactions(
    accountId: string,
    where: Prisma.TransactionWhereInput,
    page: number,
    limit: number,
  ) {
    const skip = (page - 1) * limit;
    const fullWhere: Prisma.TransactionWhereInput = { ...where, accountId };

    const [transactions, total] = await prisma.$transaction([
      prisma.transaction.findMany({
        where: fullWhere,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.transaction.count({ where: fullWhere }),
    ]);

    return { transactions, total };
  }

  async findTransactionById(accountId: string, transactionId: string) {
    return prisma.transaction.findFirst({
      where: { id: transactionId, accountId },
    });
  }
}
