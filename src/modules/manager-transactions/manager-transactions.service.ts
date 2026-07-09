import { ManagerTransactionsRepository } from "./manager-transactions.repository.js";
import {
  transactionIdParamSchema,
  listTransactionsQuerySchema,
} from "./manager-transactions.schema.js";
import { HttpError } from "../../utils/http-error.js";
import { emitRollback } from "../../realtime/monitor.js";
import type { Prisma } from "../../generated/prisma/client.js";

const ROLLBACKABLE_TYPES = ["Deposit", "Withdrawal", "Transfer_Out"];

export class ManagerTransactionsService {
  private repo: ManagerTransactionsRepository;

  constructor() {
    this.repo = new ManagerTransactionsRepository();
  }

  async listTransactions(managerId: string, query: unknown) {
    const manager = await this.getActiveManager(managerId);
    const validated = listTransactionsQuerySchema.parse(query);

    const where: Prisma.TransactionWhereInput = {};
    const accountFilter: Prisma.AccountWhereInput = {};

    if (validated.type) {
      where.type = validated.type;
    }
    if (validated.status) {
      where.status = validated.status;
    }
    if (validated.accountNumber) {
      accountFilter.accountNumber = validated.accountNumber;
    }
    if (validated.customerId) {
      accountFilter.customerId = validated.customerId;
    }

    // Branch managers only see transactions belonging to customers in their own branch.
    if (manager.role !== "Admin") {
      accountFilter.customer = { branchId: manager.branchId };
    }

    if (Object.keys(accountFilter).length > 0) {
      where.account = accountFilter;
    }

    const { transactions, total } = await this.repo.listTransactions(
      where,
      validated.page,
      validated.limit,
    );

    return {
      data: transactions,
      total,
      page: validated.page,
      limit: validated.limit,
      totalPages: Math.ceil(total / validated.limit),
    };
  }

  async getTransaction(managerId: string, transactionId: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = transactionIdParamSchema.parse({ transactionId });

    const transaction = await this.repo.findTransactionById(validated.transactionId);
    if (!transaction) {
      throw new HttpError(404, "Transaction not found");
    }

    this.assertCanAccess(manager, transaction.account.customer.branchId);

    return transaction;
  }

  async rollbackTransaction(managerId: string, transactionId: string, ipAddress?: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = transactionIdParamSchema.parse({ transactionId });

    const transaction = await this.repo.findTransactionById(validated.transactionId);
    if (!transaction) {
      throw new HttpError(404, "Transaction not found");
    }

    this.assertCanAccess(manager, transaction.account.customer.branchId);

    if (transaction.type === "Transfer_In") {
      throw new HttpError(
        400,
        "Roll back the outgoing (Transfer_Out) leg instead; both legs are reversed together",
      );
    }

    if (!ROLLBACKABLE_TYPES.includes(transaction.type)) {
      throw new HttpError(400, `A ${transaction.type} transaction cannot be rolled back`);
    }

    if (transaction.status !== "Completed") {
      throw new HttpError(
        409,
        `Only completed transactions can be rolled back (current status: ${transaction.status})`,
      );
    }

    const result = await this.repo.rollback(
      {
        id: transaction.id,
        accountId: transaction.accountId,
        type: transaction.type,
        amount: transaction.amount,
      },
      {
        managerId: manager.id,
        branchId: transaction.account.customer.branchId,
        ipAddress,
      },
    );

    if (result.status === "already_rolled_back") {
      throw new HttpError(409, "Transaction has already been rolled back");
    }

    if (result.status === "insufficient_funds") {
      const target = result.who === "recipient" ? "recipient" : "account";
      throw new HttpError(
        409,
        `Cannot roll back: the ${target} has insufficient balance (funds already spent)`,
      );
    }

    emitRollback({
      transactionId: transaction.id,
      type: transaction.type,
      amount: transaction.amount.toString(),
      accountNumber: transaction.account.accountNumber,
      customerName: transaction.account.customer.fullName,
      branchId: transaction.account.customer.branchId,
      byManagerId: manager.id,
      at: new Date().toISOString(),
    });

    return {
      transactionId: transaction.id,
      type: transaction.type,
      amount: transaction.amount,
      status: "RolledBack",
      accountBalance: result.balance,
    };
  }

  private async getActiveManager(managerId: string) {
    const manager = await this.repo.findManagerById(managerId);
    if (!manager) {
      throw new HttpError(401, "Unauthorized: Manager not found");
    }
    if (!manager.isActive) {
      throw new HttpError(403, "Your account has been deactivated");
    }
    return manager;
  }

  private assertCanAccess(
    manager: { role: string; branchId: string },
    customerBranchId: string,
  ) {
    if (manager.role !== "Admin" && manager.branchId !== customerBranchId) {
      throw new HttpError(403, "Forbidden: Cannot access another branch");
    }
  }
}
