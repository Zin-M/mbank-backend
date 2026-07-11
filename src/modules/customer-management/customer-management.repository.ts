import prisma from "../../prisma/client.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { writeAuditLog } from "../audit/audit.repository.js";
import type { AuditEntry } from "../audit/audit.repository.js";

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

  // List view adds the customer's account (number + balance) on top of the base
  // fields, so the customer table can show it without a per-row detail fetch.
  private readonly listSelect = {
    ...this.customerSelect,
    accounts: {
      select: {
        accountNumber: true,
        balance: true,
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
        select: this.listSelect,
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

  /** Customer detail view — base fields plus the customer's account(s). */
  async findCustomerDetailById(customerId: string) {
    return prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        ...this.customerSelect,
        accounts: {
          select: {
            id: true,
            accountNumber: true,
            balance: true,
            updatedAt: true,
          },
        },
      },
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

  async updateCustomer(
    customerId: string,
    data: Prisma.CustomerUncheckedUpdateInput,
    audit?: AuditEntry,
  ) {
    if (!audit) {
      return prisma.customer.update({
        where: { id: customerId },
        data,
        select: this.customerSelect,
      });
    }

    // Update + audit row commit together (atomic, consistent).
    return prisma.$transaction(async (tx) => {
      const updated = await tx.customer.update({
        where: { id: customerId },
        data,
        select: this.customerSelect,
      });
      await writeAuditLog(tx, audit);
      return updated;
    });
  }

  /**
   * Flip a customer's freeze status (Active ⇆ Frozen) with a guard on the current
   * status, so a concurrent freeze/unfreeze cannot double-apply. The audit row
   * commits atomically. Returns null when the guard matched no rows (already in the
   * target state, or no longer in the expected `from` state).
   */
  async setCustomerFreezeStatus(
    customerId: string,
    from: "Active" | "Frozen",
    to: "Active" | "Frozen",
    audit: AuditEntry,
  ) {
    return prisma.$transaction(async (tx) => {
      const claimed = await tx.customer.updateMany({
        where: { id: customerId, status: from },
        data: { status: to },
      });

      if (claimed.count === 0) {
        return null;
      }

      await writeAuditLog(tx, audit);

      return tx.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { id: true, status: true },
      });
    });
  }

  /** Number of transactions across all of a customer's accounts. */
  async countCustomerTransactions(customerId: string) {
    return prisma.transaction.count({
      where: { account: { customerId } },
    });
  }

  async deleteCustomer(customerId: string, audit?: AuditEntry) {
    return prisma.$transaction(async (tx) => {
      // The customer's account(s) have no onDelete rule, so the customer delete
      // would otherwise fail a FK constraint. The caller guarantees the customer
      // has no transaction history (guarded in the service), so removing the empty
      // account(s) here destroys no financial records. Remaining relations cascade
      // (otps, notifications, support tickets) or null-out their customer ref
      // (audit logs, security alerts, ticket messages).
      await tx.account.deleteMany({ where: { customerId } });

      // targetId is a plain TEXT column (no FK), so the deleted customer's id
      // survives in the audit trail regardless of ordering.
      if (audit) {
        await writeAuditLog(tx, audit);
      }

      return tx.customer.delete({
        where: { id: customerId },
        select: this.customerSelect,
      });
    });
  }
}
