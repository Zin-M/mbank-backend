import bcrypt from "bcrypt";
import { CustomerManagementRepository } from "./customer-management.repository.js";
import {
  customerIdParamSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
} from "./customer-management.schema.js";
import type {
  UpdateCustomerInput,
} from "./customer-management.schema.js";
import { HttpError } from "../../utils/http-error.js";
import type { CustomerStatus, Prisma } from "../../generated/prisma/client.js";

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

    return {
      data: customers,
      total,
      page: validated.page,
      limit: validated.limit,
      totalPages: Math.ceil(total / validated.limit),
    };
  }

  async getCustomer(managerId: string, customerId: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = customerIdParamSchema.parse({ customerId });

    const customer = await this.customerRepo.findCustomerById(validated.customerId);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    this.assertCanAccessCustomer(manager, customer.branchId);

    return customer;
  }

  async updateCustomer(
    managerId: string,
    customerId: string,
    data: unknown,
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

    return this.customerRepo.updateCustomer(param.customerId, updateData);
  }

  async updateCustomerStatus(
    managerId: string,
    customerId: string,
    data: unknown,
  ) {
    const manager = await this.getActiveManager(managerId);
    const param = customerIdParamSchema.parse({ customerId });
    const validated = updateCustomerStatusSchema.parse(data);

    const customer = await this.customerRepo.findCustomerById(param.customerId);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    this.assertCanAccessCustomer(manager, customer.branchId);

    const updateData = this.buildStatusUpdateData(validated.status, manager.id);

    return this.customerRepo.updateCustomer(param.customerId, updateData);
  }

  async approveCustomer(managerId: string, customerId: string) {
    return this.updateCustomerStatus(managerId, customerId, { status: "Active" });
  }

  async rejectCustomer(managerId: string, customerId: string) {
    return this.updateCustomerStatus(managerId, customerId, { status: "Rejected" });
  }

  async deleteCustomer(managerId: string, customerId: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = customerIdParamSchema.parse({ customerId });

    const customer = await this.customerRepo.findCustomerById(validated.customerId);
    if (!customer) {
      throw new HttpError(404, "Customer not found");
    }

    this.assertCanAccessCustomer(manager, customer.branchId);

    return this.customerRepo.deleteCustomer(validated.customerId);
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
}
