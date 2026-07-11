import prisma from "../../prisma/client.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { writeAuditLog } from "../audit/audit.repository.js";
import type { AuditEntry } from "../audit/audit.repository.js";

export class BranchRepository {
  private readonly branchSelect = {
    id: true,
    name: true,
    address: true,
    createdAt: true,
    _count: {
      select: {
        customers: true,
        managers: true,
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

  async listBranches(
    where: Prisma.BranchWhereInput,
    page: number,
    limit: number,
  ) {
    const skip = (page - 1) * limit;

    const [branches, total] = await prisma.$transaction([
      prisma.branch.findMany({
        where,
        select: this.branchSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.branch.count({ where }),
    ]);

    return { branches, total };
  }

  async findBranchById(branchId: string) {
    return prisma.branch.findUnique({
      where: { id: branchId },
      select: this.branchSelect,
    });
  }

  /**
   * Customer-facing branch list for the registration branch picker. Exposes only
   * the fields a prospective customer needs (id, name, address) — deliberately no
   * customer/manager counts. Ordered by name for a stable dropdown.
   */
  async listPublicBranches() {
    return prisma.branch.findMany({
      select: { id: true, name: true, address: true },
      orderBy: { name: "asc" },
    });
  }

  async branchExists(branchId: string) {
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true },
    });
    return Boolean(branch);
  }

  async findBranchByName(name: string) {
    return prisma.branch.findFirst({
      where: {
        name: {
          equals: name,
          mode: "insensitive",
        },
      },
      select: { id: true },
    });
  }

  async createBranch(
    data: Prisma.BranchUncheckedCreateInput,
    audit: AuditEntry,
  ) {
    return prisma.$transaction(async (tx) => {
      const created = await tx.branch.create({
        data,
        select: this.branchSelect,
      });
      await writeAuditLog(tx, { ...audit, targetId: created.id, branchId: created.id });
      return created;
    });
  }

  async updateBranch(
    branchId: string,
    data: Prisma.BranchUncheckedUpdateInput,
    audit: AuditEntry,
  ) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.branch.update({
        where: { id: branchId },
        data,
        select: this.branchSelect,
      });
      await writeAuditLog(tx, audit);
      return updated;
    });
  }

  async deleteBranch(branchId: string, audit: AuditEntry) {
    return prisma.$transaction(async (tx) => {
      // targetId is a plain TEXT column (no FK), so the deleted branch's id
      // survives in the audit trail regardless of ordering.
      await writeAuditLog(tx, audit);
      return tx.branch.delete({
        where: { id: branchId },
        select: this.branchSelect,
      });
    });
  }
}
