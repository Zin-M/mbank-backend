import { TransactionsRepository } from "./transactions.repository.js";
import {
  depositSchema,
  withdrawSchema,
  transferSchema,
  idempotencyKeySchema,
  listTransactionsQuerySchema,
  transactionIdParamSchema,
} from "./transactions.schema.js";
import { HttpError } from "../../utils/http-error.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { Prisma as PrismaTypes } from "../../generated/prisma/client.js";
import { emitTransaction, emitAlert } from "../../realtime/monitor.js";
import config from "../../config/index.js";

type AccountWithCustomer = {
  id: string;
  accountNumber: string;
  balance: PrismaTypes.Decimal;
  customer: { status: string; fullName: string; branchId: string };
};

export class TransactionsService {
  private repo: TransactionsRepository;

  constructor() {
    this.repo = new TransactionsRepository();
  }

  async deposit(customerId: string, body: unknown, idempotencyKeyHeader: unknown) {
    const idempotencyKey = idempotencyKeySchema.parse(idempotencyKeyHeader);
    const validated = depositSchema.parse(body);

    const account = await this.getTransactableAccount(customerId);

    const existing = await this.repo.findByIdempotencyKey(account.id, idempotencyKey);
    if (existing) {
      return { transaction: existing, balance: account.balance, replayed: true };
    }

    const amount = this.toDecimal(validated.amount);
    const result = await this.repo.deposit(account.id, amount, idempotencyKey);

    this.broadcast(account, result.transaction);

    return { transaction: result.transaction, balance: result.account.balance, replayed: false };
  }

  async withdraw(customerId: string, body: unknown, idempotencyKeyHeader: unknown) {
    const idempotencyKey = idempotencyKeySchema.parse(idempotencyKeyHeader);
    const validated = withdrawSchema.parse(body);

    const account = await this.getTransactableAccount(customerId);

    const existing = await this.repo.findByIdempotencyKey(account.id, idempotencyKey);
    if (existing) {
      return { transaction: existing, balance: account.balance, replayed: true };
    }

    const amount = this.toDecimal(validated.amount);
    await this.assertWithinDailyLimit(account.id, amount);

    const result = await this.repo.withdraw(account.id, amount, idempotencyKey);
    if (!result) {
      throw new HttpError(400, "Insufficient funds");
    }

    this.broadcast(account, result.transaction);

    return { transaction: result.transaction, balance: result.account.balance, replayed: false };
  }

  async transfer(customerId: string, body: unknown, idempotencyKeyHeader: unknown) {
    const idempotencyKey = idempotencyKeySchema.parse(idempotencyKeyHeader);
    const validated = transferSchema.parse(body);

    const senderAccount = await this.getTransactableAccount(customerId);

    const receiverAccount = await this.repo.findAccountByNumber(validated.toAccountNumber);
    if (!receiverAccount) {
      throw new HttpError(404, "Recipient account not found");
    }

    if (receiverAccount.id === senderAccount.id) {
      throw new HttpError(400, "Cannot transfer to your own account");
    }

    if (receiverAccount.customer.status !== "Active") {
      throw new HttpError(400, "Recipient account cannot receive funds");
    }

    const existing = await this.repo.findByIdempotencyKey(senderAccount.id, idempotencyKey);
    if (existing) {
      return { transaction: existing, balance: senderAccount.balance, replayed: true };
    }

    const amount = this.toDecimal(validated.amount);
    await this.assertWithinDailyLimit(senderAccount.id, amount);

    const result = await this.repo.transfer(senderAccount.id, receiverAccount.id, amount, idempotencyKey);
    if (!result) {
      throw new HttpError(400, "Insufficient funds");
    }

    this.broadcast(senderAccount, result.transaction);

    return { transaction: result.transaction, balance: result.senderAccount.balance, replayed: false };
  }

  async getMyAccount(customerId: string) {
    const account = await this.getTransactableAccount(customerId);
    return {
      accountNumber: account.accountNumber,
      balance: account.balance,
      status: account.customer.status,
    };
  }

  async listTransactions(customerId: string, query: unknown) {
    const account = await this.getTransactableAccount(customerId);
    const validated = listTransactionsQuerySchema.parse(query);

    const where: PrismaTypes.TransactionWhereInput = {};
    if (validated.type) {
      where.type = validated.type;
    }
    if (validated.status) {
      where.status = validated.status;
    }

    const { transactions, total } = await this.repo.listTransactions(
      account.id,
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

  async getTransaction(customerId: string, transactionId: string) {
    const account = await this.getTransactableAccount(customerId);
    const validated = transactionIdParamSchema.parse({ transactionId });

    const transaction = await this.repo.findTransactionById(account.id, validated.transactionId);
    if (!transaction) {
      throw new HttpError(404, "Transaction not found");
    }

    return transaction;
  }

  private async getTransactableAccount(customerId: string): Promise<AccountWithCustomer> {
    const account = await this.repo.findAccountByCustomerId(customerId);
    if (!account) {
      throw new HttpError(404, "No account found for this customer");
    }

    if (account.customer.status === "Frozen") {
      throw new HttpError(403, "Your account is frozen");
    }

    if (account.customer.status !== "Active") {
      throw new HttpError(403, "Your account is not active");
    }

    return account;
  }

  private async assertWithinDailyLimit(accountId: string, amount: PrismaTypes.Decimal) {
    const tier = await this.repo.getTierLimits(accountId);
    if (!tier) {
      return;
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const stats = await this.repo.getDailyOutboundStats(accountId, startOfToday);

    if (stats.count + 1 > tier.maxDailyCount) {
      throw new HttpError(403, "Daily transaction count limit exceeded for your account tier");
    }

    if (stats.totalAmount.plus(amount).greaterThan(tier.maxDailyAmount)) {
      throw new HttpError(403, "Daily transaction amount limit exceeded for your account tier");
    }
  }

  private toDecimal(amount: number): PrismaTypes.Decimal {
    return new Prisma.Decimal(amount.toFixed(2));
  }

  /** Push a live transaction event (and a high-value alert when warranted) to the monitoring hub. */
  private broadcast(
    account: AccountWithCustomer,
    transaction: { id: string; type: string; amount: PrismaTypes.Decimal; status: string; createdAt: Date },
  ) {
    const base = {
      accountNumber: account.accountNumber,
      customerName: account.customer.fullName,
      branchId: account.customer.branchId,
    };

    emitTransaction({
      id: transaction.id,
      type: transaction.type,
      amount: transaction.amount.toString(),
      status: transaction.status,
      createdAt: transaction.createdAt.toISOString(),
      ...base,
    });

    if (transaction.amount.greaterThanOrEqualTo(config.HIGH_VALUE_ALERT_THRESHOLD)) {
      emitAlert({
        transactionId: transaction.id,
        type: transaction.type,
        amount: transaction.amount.toString(),
        reason: `High-value ${transaction.type} of ${transaction.amount.toString()} (threshold ${config.HIGH_VALUE_ALERT_THRESHOLD})`,
        severity: "high",
        at: new Date().toISOString(),
        ...base,
      });
    }
  }
}
