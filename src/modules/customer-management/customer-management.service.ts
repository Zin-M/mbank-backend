import bcrypt from "bcrypt";
import { CustomerManagementRepository } from "./customer-management.repository.js";
import {
  customerIdParamSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
  accountActionSchema,
  overrideTierSchema,
} from "./customer-management.schema.js";
import type {
  UpdateCustomerInput,
} from "./customer-management.schema.js";
import { HttpError } from "../../utils/http-error.js";
import type { CustomerStatus, Prisma } from "../../generated/prisma/client.js";
import type { AuditEntry } from "../audit/audit.repository.js";
import { AUDIT_ACTIONS } from "../audit/audit.constants.js";
import { emitAccountFrozen, emitAccountUnfrozen } from "../../realtime/monitor.js";
import {
  sendAccountStatusEmail,
  sendTierChangeEmail,
  type AccountStatusEvent,
} from "../../utils/email.js";

export class CustomerManagementService {
  private customerRepo: CustomerManagementRepository;

  constructor() {
    this.customerRepo = new CustomerManagementRepository();
  }

  async listCustomers(managerId: string, query: unknown) {
    const manager = await this.getActiveManager(managerId);
    const validated = listCustomersQuerySchema.parse(query);

    const where: Prisma.CustomerWhereInput = {};

    if (validated.status) {
      where.status = validated.status;
    }

    if (validated.tierId) {
      where.tierId = validated.tierId;
    }

    if (validated.fullName) {
      where.fullName = { contains: validated.fullName, mode: "insensitive" };
    }

    if (validated.email) {
      where.email = { contains: validated.email, mode: "insensitive" };
    }

    if (validated.accountNumber) {
      where.accounts = {
        some: { accountNumber: { contains: validated.accountNumber, mode: "insensitive" } },
      };
    }

    if (validated.registeredFrom || validated.registeredTo) {
      where.createdAt = this.buildDateRange(validated.registeredFrom, validated.registeredTo);
    }

    if (validated.search) {
      where.OR = [
        {
          fullName: {
            contains: validated.search,
            mode: "insensitive",
          },
        },
        {
          email: {
            contains: validated.search,
            mode: "insensitive",
          },
        },
      ];
    }

    if (manager.role === "Admin") {
      if (validated.branchId) {
        where.branchId = validated.branchId;
      }
    } else {
      if (validated.branchId && validated.branchId !== manager.branchId) {
        throw new HttpError(403, "Forbidden: Cannot access another branch");
      }

      where.branchId = manager.branchId;
    }

    const { customers, total } = await this.customerRepo.listCustomers(
      where,
      validated.page,
      validated.limit,
    );

    // One account per customer — expose it as a flat `account` object (or null).
    const data = customers.map(({ accounts, ...rest }) => ({
      ...rest,
      account: accounts[0] ?? null,
    }));

    return {
      data,
      total,
      page: validated.page,
      limit: validated.limit,
      totalPages: Math.ceil(total / validated.limit),
    };
  }

  async getCustomer(managerId: string, customerId: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = customerIdParamSchema.parse({ customerId });

    const customer = await this.customerRepo.findCustomerDetailById(validated.customerId);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    this.assertCanAccessCustomer(manager, customer.branchId);

    // The domain has one account per customer; expose it as a single object.
    const { accounts, ...rest } = customer;
    return { ...rest, account: accounts[0] ?? null };
  }

  async updateCustomer(
    managerId: string,
    customerId: string,
    data: unknown,
    ipAddress?: string,
  ) {
    const manager = await this.getActiveManager(managerId);
    const param = customerIdParamSchema.parse({ customerId });
    const validated = updateCustomerSchema.parse(data);

    const customer = await this.customerRepo.findCustomerById(param.customerId);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    this.assertCanAccessCustomer(manager, customer.branchId);

    if (manager.role !== "Admin" && validated.branchId && validated.branchId !== manager.branchId) {
      throw new HttpError(403, "Forbidden: Cannot move customer to another branch");
    }

    if (validated.email) {
      const existing = await this.customerRepo.findCustomerByEmail(validated.email);
      if (existing && existing.id !== param.customerId) {
        throw new HttpError(400, "Email is already registered");
      }
    }

    if (validated.branchId) {
      const branchExists = await this.customerRepo.branchExists(validated.branchId);
      if (!branchExists) {
        throw new HttpError(404, "Branch not found");
      }
    }

    if (validated.tierId) {
      const tierExists = await this.customerRepo.tierExists(validated.tierId);
      if (!tierExists) {
        throw new HttpError(404, "Account tier not found");
      }
    }

    const updateData = await this.buildCustomerUpdateData(validated, manager.id);

    const tierChanged = Boolean(validated.tierId) && validated.tierId !== customer.tierId;
    const audit = this.buildAuditEntry(
      manager.id,
      customer.branchId,
      param.customerId,
      tierChanged ? AUDIT_ACTIONS.CUSTOMER_TIER_CHANGED : AUDIT_ACTIONS.CUSTOMER_UPDATED,
      tierChanged
        ? { from: customer.tierId, to: validated.tierId }
        : { changed: Object.keys(validated) },
      ipAddress,
    );

    return this.customerRepo.updateCustomer(param.customerId, updateData, audit);
  }

  async updateCustomerStatus(
    managerId: string,
    customerId: string,
    data: unknown,
    ipAddress?: string,
  ) {
    const manager = await this.getActiveManager(managerId);
    const param = customerIdParamSchema.parse({ customerId });
    const validated = updateCustomerStatusSchema.parse(data);

    const customer = await this.customerRepo.findCustomerById(param.customerId);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    this.assertCanAccessCustomer(manager, customer.branchId);
    this.assertValidKycTransition(customer.status, validated.status);

    const updateData = this.buildStatusUpdateData(validated.status, manager.id);

    const audit = this.buildAuditEntry(
      manager.id,
      customer.branchId,
      param.customerId,
      this.statusActionType(validated.status),
      { from: customer.status, to: validated.status },
      ipAddress,
    );

    const updated = await this.customerRepo.updateCustomer(param.customerId, updateData, audit);

    const event: AccountStatusEvent =
      validated.status === "Active"
        ? "approved"
        : validated.status === "Rejected"
          ? "rejected"
          : "status_changed";
    this.notifyAccountStatus(customer, event, validated.status);

    return updated;
  }

  async approveCustomer(managerId: string, customerId: string, ipAddress?: string) {
    return this.updateCustomerStatus(managerId, customerId, { status: "Active" }, ipAddress);
  }

  async rejectCustomer(managerId: string, customerId: string, ipAddress?: string) {
    return this.updateCustomerStatus(managerId, customerId, { status: "Rejected" }, ipAddress);
  }

  async freezeAccount(managerId: string, customerId: string, body: unknown, ipAddress?: string) {
    return this.changeFreezeStatus(managerId, customerId, body, "freeze", ipAddress);
  }

  async unfreezeAccount(managerId: string, customerId: string, body: unknown, ipAddress?: string) {
    return this.changeFreezeStatus(managerId, customerId, body, "unfreeze", ipAddress);
  }

  /**
   * Freeze or unfreeze a customer by flipping their status (Active ⇆ Frozen). A
   * frozen customer is blocked from all deposits, withdrawals, and transfers (both
   * sending and receiving) until unfrozen. The status flip and its audit row commit
   * atomically; a live account:frozen / account:unfrozen event is pushed to the
   * monitoring dashboard. Only Active customers can be frozen (and only Frozen ones
   * unfrozen) — this never overrides the KYC lifecycle states.
   */
  private async changeFreezeStatus(
    managerId: string,
    customerId: string,
    body: unknown,
    action: "freeze" | "unfreeze",
    ipAddress?: string,
  ) {
    const manager = await this.getActiveManager(managerId);
    const { customerId: id } = customerIdParamSchema.parse({ customerId });
    const { reason } = accountActionSchema.parse(body ?? {});

    const customer = await this.customerRepo.findCustomerDetailById(id);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    this.assertCanAccessCustomer(manager, customer.branchId);

    const isFreeze = action === "freeze";
    const from = isFreeze ? "Active" : "Frozen";
    const to = isFreeze ? "Frozen" : "Active";

    if (customer.status === to) {
      throw new HttpError(409, isFreeze ? "Customer is already frozen" : "Customer is not frozen");
    }
    if (customer.status !== from) {
      throw new HttpError(
        409,
        isFreeze
          ? `Only active customers can be frozen (current status: ${customer.status})`
          : `Only frozen customers can be unfrozen (current status: ${customer.status})`,
      );
    }

    const account = customer.accounts[0] ?? null;

    const audit = this.buildFreezeAuditEntry(
      manager.id,
      customer.branchId,
      id,
      isFreeze ? AUDIT_ACTIONS.ACCOUNT_FROZEN : AUDIT_ACTIONS.ACCOUNT_UNFROZEN,
      { from, to, reason: reason ?? null, accountNumber: account?.accountNumber ?? null },
      ipAddress,
    );

    const updated = await this.customerRepo.setCustomerFreezeStatus(id, from, to, audit);
    if (!updated) {
      // Lost a race with a concurrent freeze/unfreeze of the same customer.
      throw new HttpError(409, isFreeze ? "Customer is already frozen" : "Customer is not frozen");
    }

    const event = {
      accountId: account?.id ?? "",
      accountNumber: account?.accountNumber ?? "",
      customerId: customer.id,
      customerName: customer.fullName,
      branchId: customer.branchId,
      status: updated.status as "Active" | "Frozen",
      reason: reason ?? null,
      byManagerId: manager.id,
      at: new Date().toISOString(),
    };
    if (isFreeze) {
      emitAccountFrozen(event);
    } else {
      emitAccountUnfrozen(event);
    }

    this.notifyAccountStatus(customer, isFreeze ? "frozen" : "unfrozen", to, reason ?? null);

    return {
      customerId: customer.id,
      status: updated.status,
      accountNumber: account?.accountNumber ?? null,
    };
  }

  async deleteCustomer(managerId: string, customerId: string, ipAddress?: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = customerIdParamSchema.parse({ customerId });

    const customer = await this.customerRepo.findCustomerById(validated.customerId);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    this.assertCanAccessCustomer(manager, customer.branchId);

    // Deleting a customer removes their account(s) too. Refuse when there is any
    // transaction history so the financial/audit trail is never destroyed — a
    // manager who wants to disable such a customer should freeze them instead.
    const txCount = await this.customerRepo.countCustomerTransactions(validated.customerId);
    if (txCount > 0) {
      throw new HttpError(
        409,
        "Cannot delete a customer with transaction history. Freeze the account instead.",
      );
    }

    const audit = this.buildAuditEntry(
      manager.id,
      customer.branchId,
      validated.customerId,
      AUDIT_ACTIONS.CUSTOMER_DELETED,
      { email: customer.email, status: customer.status },
      ipAddress,
    );

    return this.customerRepo.deleteCustomer(validated.customerId, audit);
  }

  /**
   * Manually set a customer's tier, bypassing the automated tier-evaluation
   * thresholds. Records an immutable audit entry marked as a manual override
   * (with the manager's reason), distinguishing it from SYSTEM auto-upgrades.
   */
  async overrideTier(managerId: string, customerId: string, body: unknown, ipAddress?: string) {
    const manager = await this.getActiveManager(managerId);
    const param = customerIdParamSchema.parse({ customerId });
    const validated = overrideTierSchema.parse(body);

    const customer = await this.customerRepo.findCustomerById(param.customerId);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    this.assertCanAccessCustomer(manager, customer.branchId);

    const tierExists = await this.customerRepo.tierExists(validated.tierId);
    if (!tierExists) {
      throw new HttpError(404, "Account tier not found");
    }

    if (customer.tierId === validated.tierId) {
      throw new HttpError(400, "Customer is already on this tier");
    }

    const audit = this.buildAuditEntry(
      manager.id,
      customer.branchId,
      param.customerId,
      AUDIT_ACTIONS.CUSTOMER_TIER_CHANGED,
      { from: customer.tierId, to: validated.tierId, reason: validated.reason ?? null, manual: true },
      ipAddress,
    );

    const updated = await this.customerRepo.updateCustomer(
      param.customerId,
      { tierId: validated.tierId },
      audit,
    );

    // customerSelect includes tier{name}: `customer.tier` is the old tier,
    // `updated.tier` the new one.
    void sendTierChangeEmail(customer.email, customer.fullName, {
      fromTier: customer.tier.name,
      toTier: updated.tier.name,
      automated: false,
      reason: validated.reason ?? null,
    }).catch((err) => console.error("Failed to send tier change email:", err));

    return updated;
  }

  /**
   * Build an inclusive createdAt range filter. A date-only `to` value (e.g.
   * "2026-07-01", no time component) is bumped to the end of that day so the
   * whole day is included rather than being cut off at midnight.
   */
  private buildDateRange(from?: string, to?: string): Prisma.DateTimeFilter {
    const range: Prisma.DateTimeFilter = {};
    if (from) {
      range.gte = new Date(from);
    }
    if (to) {
      const toDate = new Date(to);
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        toDate.setUTCHours(23, 59, 59, 999);
      }
      range.lte = toDate;
    }
    return range;
  }

  /** Best-effort account-status email — never blocks or fails the operation. */
  private notifyAccountStatus(
    customer: { email: string; fullName: string },
    event: AccountStatusEvent,
    newStatus: string,
    reason?: string | null,
  ) {
    void sendAccountStatusEmail(customer.email, customer.fullName, {
      event,
      newStatus,
      reason: reason ?? null,
    }).catch((err) => console.error("Failed to send account status email:", err));
  }

  private async getActiveManager(managerId: string) {
    const manager = await this.customerRepo.findManagerById(managerId);
    if (!manager) {
      throw new HttpError(401, "Unauthorized: Manager not found");
    }

    if (!manager.isActive) {
      throw new HttpError(403, "Your account has been deactivated");
    }

    return manager;
  }

  private assertCanAccessCustomer(
    manager: Awaited<ReturnType<CustomerManagementRepository["findManagerById"]>>,
    customerBranchId: string,
  ) {
    if (!manager) {
      throw new HttpError(401, "Unauthorized: Manager not found");
    }

    if (manager.role !== "Admin" && manager.branchId !== customerBranchId) {
      throw new HttpError(403, "Forbidden: Cannot access another branch");
    }
  }

  private async buildCustomerUpdateData(
    validated: UpdateCustomerInput,
    approvedBy: string,
  ) {
    const updateData: Prisma.CustomerUncheckedUpdateInput = {};

    if (validated.branchId) {
      updateData.branchId = validated.branchId;
    }
    if (validated.tierId) {
      updateData.tierId = validated.tierId;
    }
    if (validated.fullName) {
      updateData.fullName = validated.fullName;
    }
    if (validated.email) {
      updateData.email = validated.email;
    }
    if (validated.password) {
      updateData.passwordHash = await bcrypt.hash(validated.password, 12);
    }
    if (validated.status) {
      Object.assign(updateData, this.buildStatusUpdateData(validated.status, approvedBy));
    }

    return updateData;
  }

  private buildStatusUpdateData(
    status: CustomerStatus,
    managerId: string,
  ): Prisma.CustomerUncheckedUpdateInput {
    return {
      status,
      approvedBy: status === "Active" || status === "Rejected" ? managerId : null,
    };
  }

  private statusActionType(status: CustomerStatus): string {
    if (status === "Active") return AUDIT_ACTIONS.CUSTOMER_APPROVED;
    if (status === "Rejected") return AUDIT_ACTIONS.CUSTOMER_REJECTED;
    return AUDIT_ACTIONS.CUSTOMER_STATUS_CHANGED;
  }

  /**
   * Enforce the KYC state machine for manager-driven status changes. Critically,
   * a customer can only be Approved (Active) from Pending_Approval — a state only
   * reachable after successful OTP email verification — so approval can never
   * bypass the two-step KYC/AML verification. Freeze/unfreeze (Active⇆Frozen) have
   * their own dedicated endpoints and are not routed through here.
   */
  private assertValidKycTransition(from: CustomerStatus, to: CustomerStatus) {
    const allowed: Record<CustomerStatus, CustomerStatus[]> = {
      Unverified: ["Rejected"],
      Pending_Approval: ["Active", "Rejected"],
      Active: [],
      Rejected: [],
      Frozen: [],
    };

    if (from === to) {
      throw new HttpError(409, `Customer is already ${to}`);
    }

    if (!allowed[from].includes(to)) {
      if (to === "Active" && from === "Unverified") {
        throw new HttpError(409, "Customer must complete email (OTP) verification before approval");
      }
      throw new HttpError(409, `Cannot change customer status from ${from} to ${to}`);
    }
  }

  private buildAuditEntry(
    managerId: string,
    branchId: string,
    customerId: string,
    actionType: string,
    metadata: Prisma.InputJsonValue,
    ipAddress?: string,
  ): AuditEntry {
    return {
      actorType: "Manager",
      managerId,
      branchId,
      actionType,
      targetType: "Customer",
      targetId: customerId,
      metadata,
      ipAddress,
    };
  }

  private buildFreezeAuditEntry(
    managerId: string,
    branchId: string,
    customerId: string,
    actionType: string,
    metadata: Prisma.InputJsonValue,
    ipAddress?: string,
  ): AuditEntry {
    return {
      actorType: "Manager",
      managerId,
      customerId,
      branchId,
      actionType,
      targetType: "Customer",
      targetId: customerId,
      metadata,
      ipAddress,
    };
  }
}
