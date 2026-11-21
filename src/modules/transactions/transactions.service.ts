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
import { emitTransaction } from "../../realtime/monitor.js";
import { AlertService } from "../alerts/alert.service.js";
import { StepUpAuthService } from "./step-up-auth.service.js";
import { getSystemFlags } from "../system-settings/system-settings.cache.js";

type AccountWithCustomer = {
  id: string;
  accountNumber: string;
  balance: PrismaTypes.Decimal;
  customer: { status: string; fullName: string; email: string; branchId: string };
};

export class TransactionsService {
  private repo: TransactionsRepository;
  private alertService: AlertService;
  private stepUpAuth: StepUpAuthService;

  constructor() {
    this.repo = new TransactionsRepository();
    this.alertService = new AlertService();
    this.stepUpAuth = new StepUpAuthService();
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
    await this.assertWithinPerTxnCap(amount);
    let result: Awaited<ReturnType<TransactionsRepository["deposit"]>>;
    try {
      result = await this.repo.deposit(account.id, amount, idempotencyKey);
    } catch (error) {
      if (this.isDuplicateIdempotencyKey(error)) {
        return this.replayAfterRace(customerId, account.id, idempotencyKey);
      }
      throw error;
    }

    await this.broadcast(customerId, account, result.transaction);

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
    await this.assertWithinPerTxnCap(amount);
    await this.enforceDailyLimit(customerId, account, amount, validated.stepUpOtp);

    let result: Awaited<ReturnType<TransactionsRepository["withdraw"]>>;
    try {
      result = await this.repo.withdraw(account.id, amount, idempotencyKey);
    } catch (error) {
      if (this.isDuplicateIdempotencyKey(error)) {
        return this.replayAfterRace(customerId, account.id, idempotencyKey);
      }
      throw error;
    }
    if (!result) {
      throw new HttpError(400, "Insufficient funds");
    }

    await this.broadcast(customerId, account, result.transaction);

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
    await this.assertWithinPerTxnCap(amount);
    await this.enforceDailyLimit(customerId, senderAccount, amount, validated.stepUpOtp);

    let result: Awaited<ReturnType<TransactionsRepository["transfer"]>>;
    try {
      result = await this.repo.transfer(senderAccount.id, receiverAccount.id, amount, idempotencyKey);
    } catch (error) {
      if (this.isDuplicateIdempotencyKey(error)) {
        return this.replayAfterRace(customerId, senderAccount.id, idempotencyKey);
      }
      throw error;
    }
    if (!result) {
      throw new HttpError(400, "Insufficient funds");
    }

    await this.broadcast(customerId, senderAccount, result.transaction);

    return { transaction: result.transaction, balance: result.senderAccount.balance, replayed: false };
  }

  // Two requests with the same Idempotency-Key can both pass the replay check before
  // either commits. The unique (account_id, idempotency_key) index lets only one
  // commit; the other's DB transaction rolls back (no money moves) and Prisma throws
  // P2002. Answer that request as a normal replay instead of a 500.
  private isDuplicateIdempotencyKey(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
  }

  private async replayAfterRace(customerId: string, accountId: string, idempotencyKey: string) {
    const existing = await this.repo.findByIdempotencyKey(accountId, idempotencyKey);
    if (!existing) {
      throw new HttpError(409, "A request with this Idempotency-Key is still being processed");
    }
    const account = await this.getTransactableAccount(customerId);
    return { transaction: existing, balance: account.balance, replayed: true };
  }

  async getMyAccount(customerId: string) {
    const account = await this.getTransactableAccount(customerId);
    return {
      accountNumber: account.accountNumber,
      balance: account.balance,
      status: account.customer.status,
    };
  }

  // Effective daily limits use the tier value, or the global default when the tier
  // value is 0; a resulting 0 means unlimited (reported as null).
  async getMySettings(customerId: string) {
    const account = await this.repo.getAccountWithTier(customerId);
    if (!account) {
      throw new HttpError(404, "No account found for this customer");
    }

    const flags = await getSystemFlags();
    const tier = account.customer.tier;

    const effectiveAmount = tier.maxDailyAmount.greaterThan(0)
      ? tier.maxDailyAmount
      : flags.defaultDailyAmountLimit;
    const effectiveCount = tier.maxDailyCount > 0 ? tier.maxDailyCount : flags.defaultDailyCountLimit;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const stats = await this.repo.getDailyOutboundStats(account.id, startOfToday);

    const amountUnlimited = effectiveAmount.lessThanOrEqualTo(0);
    const countUnlimited = effectiveCount <= 0;

    return {
      account: {
        accountNumber: account.accountNumber,
        balance: account.balance.toFixed(2),
        status: account.customer.status,
      },
      tier: {
        id: tier.id,
        name: tier.name,
        requiresStepUpAuth: tier.requiresStepUpAuth,
      },
      dailyLimits: {
        // Limits apply to outbound activity (withdrawals + outgoing transfers).
        amount: {
          limit: amountUnlimited ? null : effectiveAmount.toFixed(2),
          used: stats.totalAmount.toFixed(2),
          remaining: amountUnlimited
            ? null
            : Prisma.Decimal.max(effectiveAmount.minus(stats.totalAmount), 0).toFixed(2),
        },
        count: {
          limit: countUnlimited ? null : effectiveCount,
          used: stats.count,
          remaining: countUnlimited ? null : Math.max(effectiveCount - stats.count, 0),
        },
      },
      perTransactionCap: flags.maxAmountPerTransaction.greaterThan(0)
        ? flags.maxAmountPerTransaction.toFixed(2)
        : null,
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

  /** Reject a single transaction exceeding the global per-transaction cap (0 = no cap). */
  private async assertWithinPerTxnCap(amount: PrismaTypes.Decimal) {
    const flags = await getSystemFlags();
    const cap = flags.maxAmountPerTransaction;
    if (cap.greaterThan(0) && amount.greaterThan(cap)) {
      throw new HttpError(400, `Amount exceeds the maximum allowed per transaction (${cap.toString()})`);
    }
  }

  // Exceeding a daily limit is a hard 403 — unless the tier has requiresStepUpAuth,
  // where the limit is soft: without a stepUpOtp the request is answered 428 and an
  // OTP emailed; a valid single-use code lets the transaction proceed past the limit.
  private async enforceDailyLimit(
    customerId: string,
    account: AccountWithCustomer,
    amount: PrismaTypes.Decimal,
    stepUpOtp?: string,
  ) {
    const tier = await this.repo.getTierLimits(account.id);
    if (!tier) {
      return;
    }

    // A tier limit of 0 falls back to the global default; if both are 0, the
    // respective limit is treated as unlimited.
    const flags = await getSystemFlags();
    const maxCount = tier.maxDailyCount > 0 ? tier.maxDailyCount : flags.defaultDailyCountLimit;
    const maxAmount = tier.maxDailyAmount.greaterThan(0)
      ? tier.maxDailyAmount
      : flags.defaultDailyAmountLimit;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const stats = await this.repo.getDailyOutboundStats(account.id, startOfToday);

    const countExceeded = maxCount > 0 && stats.count + 1 > maxCount;
    const amountExceeded =
      maxAmount.greaterThan(0) && stats.totalAmount.plus(amount).greaterThan(maxAmount);

    if (!countExceeded && !amountExceeded) {
      return;
    }

    if (!tier.requiresStepUpAuth) {
      throw new HttpError(
        403,
        countExceeded
          ? "Daily transaction count limit exceeded"
          : "Daily transaction amount limit exceeded",
      );
    }

    if (!stepUpOtp) {
      await this.stepUpAuth.challenge({
        id: customerId,
        email: account.customer.email,
        fullName: account.customer.fullName,
      });
    } else {
      await this.stepUpAuth.verify(customerId, stepUpOtp);
    }
  }

  private toDecimal(amount: number): PrismaTypes.Decimal {
    return new Prisma.Decimal(amount.toFixed(2));
  }

  /**
   * Push a live transaction event to the monitoring hub, and — for high-value
   * transactions — persist a security alert (which also emits `alert:new`).
   */
  private async broadcast(
    customerId: string,
    account: AccountWithCustomer,
    transaction: { id: string; type: string; amount: PrismaTypes.Decimal; status: string; createdAt: Date },
  ) {
    emitTransaction({
      id: transaction.id,
      type: transaction.type,
      amount: transaction.amount.toString(),
      status: transaction.status,
      createdAt: transaction.createdAt.toISOString(),
      accountNumber: account.accountNumber,
      customerName: account.customer.fullName,
      branchId: account.customer.branchId,
    });

    const flags = await getSystemFlags();
    if (transaction.amount.greaterThanOrEqualTo(flags.highValueAlertThreshold)) {
      await this.alertService.raiseHighValueAlert({
        transactionId: transaction.id,
        customerId,
        branchId: account.customer.branchId,
        transactionType: transaction.type,
        amount: transaction.amount.toString(),
        accountNumber: account.accountNumber,
        customerName: account.customer.fullName,
        severity: "High",
        reason: `High-value ${transaction.type} of ${transaction.amount.toString()} (threshold ${flags.highValueAlertThreshold.toString()})`,
      });
    }
  }
}
