import { BranchRepository } from "./branch.repository.js";
import {
  branchIdParamSchema,
  listBranchesQuerySchema,
  createBranchSchema,
  updateBranchSchema,
} from "./branch.schema.js";
import { HttpError } from "../../utils/http-error.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { AuditEntry } from "../audit/audit.repository.js";
import { AUDIT_ACTIONS } from "../audit/audit.constants.js";

export class BranchService {
  private branchRepo: BranchRepository;

  constructor() {
    this.branchRepo = new BranchRepository();
  }

  async listBranches(managerId: string, query: unknown) {
    await this.getActiveManager(managerId);
    const validated = listBranchesQuerySchema.parse(query);

    const where: Prisma.BranchWhereInput = {};

    if (validated.search) {
      where.OR = [
        { name: { contains: validated.search, mode: "insensitive" } },
        { address: { contains: validated.search, mode: "insensitive" } },
      ];
    }

    const { branches, total } = await this.branchRepo.listBranches(
      where,
      validated.page,
      validated.limit,
    );

    return {
      data: branches,
      total,
      page: validated.page,
      limit: validated.limit,
      totalPages: Math.ceil(total / validated.limit),
    };
  }

  /**
   * Public, unauthenticated branch list for the customer registration branch
   * picker. Returns a flat list (no pagination, minimal fields) — there are few
   * branches and the frontend renders them all in a dropdown.
   */
  async listPublicBranches() {
    const branches = await this.branchRepo.listPublicBranches();
    return { data: branches };
  }

  async getBranch(managerId: string, branchId: string) {
    await this.getActiveManager(managerId);
    const validated = branchIdParamSchema.parse({ branchId });

    const branch = await this.branchRepo.findBranchById(validated.branchId);
    if (!branch) {
      throw new HttpError(404, "Branch not found");
    }

    return branch;
  }

  async createBranch(managerId: string, data: unknown, ipAddress?: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = createBranchSchema.parse(data);

    const existing = await this.branchRepo.findBranchByName(validated.name);
    if (existing) {
      throw new HttpError(409, "A branch with this name already exists");
    }

    const createData: Prisma.BranchUncheckedCreateInput = {
      name: validated.name,
      address: validated.address ?? null,
    };

    const audit = this.buildAuditEntry(
      manager.id,
      // Placeholder — the repository fills in the created branch's id atomically.
      "",
      AUDIT_ACTIONS.BRANCH_CREATED,
      { name: validated.name, address: validated.address ?? null },
      ipAddress,
    );

    return this.branchRepo.createBranch(createData, audit);
  }

  async updateBranch(
    managerId: string,
    branchId: string,
    data: unknown,
    ipAddress?: string,
  ) {
    const manager = await this.getActiveManager(managerId);
    const param = branchIdParamSchema.parse({ branchId });
    const validated = updateBranchSchema.parse(data);

    const branch = await this.branchRepo.findBranchById(param.branchId);
    if (!branch) {
      throw new HttpError(404, "Branch not found");
    }

    if (validated.name && validated.name.toLowerCase() !== branch.name.toLowerCase()) {
      const existing = await this.branchRepo.findBranchByName(validated.name);
      if (existing && existing.id !== param.branchId) {
        throw new HttpError(409, "A branch with this name already exists");
      }
    }

    const updateData: Prisma.BranchUncheckedUpdateInput = {};
    if (validated.name !== undefined) {
      updateData.name = validated.name;
    }
    if (validated.address !== undefined) {
      updateData.address = validated.address;
    }

    const audit = this.buildAuditEntry(
      manager.id,
      param.branchId,
      AUDIT_ACTIONS.BRANCH_UPDATED,
      { changed: Object.keys(validated) },
      ipAddress,
    );

    return this.branchRepo.updateBranch(param.branchId, updateData, audit);
  }

  async deleteBranch(managerId: string, branchId: string, ipAddress?: string) {
    const manager = await this.getActiveManager(managerId);
    const validated = branchIdParamSchema.parse({ branchId });

    const branch = await this.branchRepo.findBranchById(validated.branchId);
    if (!branch) {
      throw new HttpError(404, "Branch not found");
    }

    // Guard the foreign-key relations — a branch with customers or managers still
    // attached must not be deleted (it would orphan those records / violate the FK).
    if (branch._count.customers > 0 || branch._count.managers > 0) {
      throw new HttpError(
        409,
        `Cannot delete a branch with ${branch._count.customers} customer(s) and ${branch._count.managers} manager(s) still assigned`,
      );
    }

    const audit = this.buildAuditEntry(
      manager.id,
      validated.branchId,
      AUDIT_ACTIONS.BRANCH_DELETED,
      { name: branch.name },
      ipAddress,
    );

    return this.branchRepo.deleteBranch(validated.branchId, audit);
  }

  private async getActiveManager(managerId: string) {
    const manager = await this.branchRepo.findManagerById(managerId);
    if (!manager) {
      throw new HttpError(401, "Unauthorized: Manager not found");
    }

    if (!manager.isActive) {
      throw new HttpError(403, "Your account has been deactivated");
    }

    return manager;
  }

  private buildAuditEntry(
    managerId: string,
    branchId: string,
    actionType: string,
    metadata: Prisma.InputJsonValue,
    ipAddress?: string,
  ): AuditEntry {
    return {
      actorType: "Manager",
      managerId,
      branchId,
      actionType,
      targetType: "Branch",
      targetId: branchId,
      metadata,
      ipAddress,
    };
  }
}
