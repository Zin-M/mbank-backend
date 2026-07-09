import prisma from "../../prisma/client.js";
import { Prisma } from "../../generated/prisma/client.js";
import { writeAuditLog } from "../audit/audit.repository.js";
import { AUDIT_ACTIONS } from "../audit/audit.constants.js";

export type RollbackResult =
  | { status: "already_rolled_back" }
  | { status: "insufficient_funds"; who: "account" | "recipient" }
  | { status: "ok"; balance: Prisma.Decimal };

export class ManagerTransactionsRepository {
  private readonly transactionInclude = {
    account: {
      select: {
        id: true,
        accountNumber: true,
        status: true,
        customer: {
          select: { id: true, fullName: true, branchId: true },
        },
      },
    },
  } as const;

  async findManagerById(managerId: string) {
    return prisma.manager.findUnique({
      where: { id: managerId },
      select: { id: true, branchId: true, role: true, isActive: true },
    });
  }

  async findTransactionById(transactionId: string) {
    return prisma.transaction.findUnique({
      where: { id: transactionId },
      include: this.transactionInclude,
    });
  }

  async listTransactions(
    where: Prisma.TransactionWhereInput,
    page: number,
    limit: number,
  ) {
    const skip = (page - 1) * limit;

    const [transactions, total] = await prisma.$transaction([
      prisma.transaction.findMany({
        where,
        include: this.transactionInclude,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.transaction.count({ where }),
    ]);

    return { transactions, total };
  }

  /**
   * Atomically reverse a completed transaction. The original is claimed with a
   * status guard so a concurrent rollback of the same transaction cannot double-apply.
   * Any failure (e.g. insufficient balance to claw back) aborts the whole transaction,
   * leaving the original untouched.
   */
  async rollback(
    original: {
      id: string;
      accountId: string;
      type: string;
      amount: Prisma.Decimal;
    },
    audit: { managerId: string; branchId: string; ipAddress?: string | null },
  ): Promise<RollbackResult> {
    return prisma.$transaction(async (tx) => {
      const claimed = await tx.transaction.updateMany({
        where: { id: original.id, status: "Completed" },
        data: { status: "RolledBack" },
      });

      if (claimed.count === 0) {
        return { status: "already_rolled_back" } as const;
      }

      // Audit row commits atomically with the reversal; if the reversal aborts
      // below (e.g. insufficient balance), this row is rolled back too.
      await writeAuditLog(tx, {
        actorType: "Manager",
        managerId: audit.managerId,
        branchId: audit.branchId,
        actionType: AUDIT_ACTIONS.TRANSACTION_ROLLED_BACK,
        targetType: "Transaction",
        targetId: original.id,
        metadata: { type: original.type, amount: original.amount.toString() },
        ipAddress: audit.ipAddress,
      });

      const amount = original.amount;

      if (original.type === "Deposit") {
        const debited = await tx.account.updateMany({
          where: { id: original.accountId, balance: { gte: amount } },
          data: { balance: { decrement: amount } },
        });
        if (debited.count === 0) {
          throw new InsufficientFundsError("account");
        }

        await tx.transaction.create({
          data: {
            accountId: original.accountId,
            type: "Reversal_Debit",
            amount,
            status: "Completed",
            referenceId: original.id,
          },
        });

        const account = await tx.account.findUniqueOrThrow({ where: { id: original.accountId } });
        return { status: "ok", balance: account.balance } as const;
      }

      if (original.type === "Withdrawal") {
        await tx.account.update({
          where: { id: original.accountId },
          data: { balance: { increment: amount } },
        });

        await tx.transaction.create({
          data: {
            accountId: original.accountId,
            type: "Reversal_Credit",
            amount,
            status: "Completed",
            referenceId: original.id,
          },
        });

        const account = await tx.account.findUniqueOrThrow({ where: { id: original.accountId } });
        return { status: "ok", balance: account.balance } as const;
      }

      // Transfer_Out: credit the sender back, debit the recipient.
      const inLeg = await tx.transaction.findFirst({
        where: { referenceId: original.id, type: "Transfer_In" },
      });

      if (inLeg) {
        const debited = await tx.account.updateMany({
          where: { id: inLeg.accountId, balance: { gte: amount } },
          data: { balance: { decrement: amount } },
        });
        if (debited.count === 0) {
          throw new InsufficientFundsError("recipient");
        }

        await tx.transaction.updateMany({
          where: { id: inLeg.id, status: "Completed" },
          data: { status: "RolledBack" },
        });

        await tx.transaction.create({
          data: {
            accountId: inLeg.accountId,
            type: "Reversal_Debit",
            amount,
            status: "Completed",
            referenceId: inLeg.id,
          },
        });
      }

      await tx.account.update({
        where: { id: original.accountId },
        data: { balance: { increment: amount } },
      });

      await tx.transaction.create({
        data: {
          accountId: original.accountId,
          type: "Reversal_Credit",
          amount,
          status: "Completed",
          referenceId: original.id,
        },
      });

      const senderAccount = await tx.account.findUniqueOrThrow({ where: { id: original.accountId } });
      return { status: "ok", balance: senderAccount.balance } as const;
    }).catch((error) => {
      if (error instanceof InsufficientFundsError) {
        return { status: "insufficient_funds", who: error.who } as const;
      }
      throw error;
    });
  }
}

class InsufficientFundsError extends Error {
  constructor(public who: "account" | "recipient") {
    super("Insufficient funds to roll back");
  }
}
