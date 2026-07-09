import prisma from "../../prisma/client.js";
import { Prisma } from "../../generated/prisma/client.js";

export class MonitoringRepository {
  async findManagerById(managerId: string) {
    return prisma.manager.findUnique({
      where: { id: managerId },
      select: { id: true, branchId: true, role: true, isActive: true },
    });
  }

  async customerCountsByStatus(branchId: string | null) {
    return prisma.customer.groupBy({
      by: ["status"],
      where: branchId ? { branchId } : {},
      _count: { _all: true },
    });
  }

  async accountCounts(branchId: string | null) {
    const accountWhere = branchId ? { customer: { branchId } } : {};
    const frozenWhere: Prisma.CustomerWhereInput = branchId
      ? { branchId, status: "Frozen" }
      : { status: "Frozen" };

    // Freeze now lives on the customer, so frozen count = frozen customers (1 account each).
    const [total, frozen] = await prisma.$transaction([
      prisma.account.count({ where: accountWhere }),
      prisma.customer.count({ where: frozenWhere }),
    ]);

    return { total, frozen };
  }

  async transactionStatsSince(since: Date, branchId: string | null) {
    const branchFilter: Prisma.TransactionWhereInput = branchId
      ? { account: { customer: { branchId } } }
      : {};

    const [byStatus, completedVolume] = await prisma.$transaction([
      prisma.transaction.groupBy({
        by: ["status"],
        where: { ...branchFilter, createdAt: { gte: since } },
        _count: { _all: true },
      }),
      prisma.transaction.aggregate({
        where: { ...branchFilter, status: "Completed", createdAt: { gte: since } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

    return {
      byStatus,
      completedVolume: completedVolume._sum.amount ?? new Prisma.Decimal(0),
      completedCount: completedVolume._count._all,
    };
  }

  async recentTransactions(limit: number, branchId: string | null) {
    return prisma.transaction.findMany({
      where: branchId ? { account: { customer: { branchId } } } : {},
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        type: true,
        amount: true,
        status: true,
        createdAt: true,
        account: {
          select: {
            accountNumber: true,
            customer: { select: { fullName: true, branchId: true } },
          },
        },
      },
    });
  }

  async getMaintenanceMode() {
    const settings = await prisma.systemSetting.findUnique({
      where: { id: 1 },
      select: { maintenanceMode: true },
    });
    return settings?.maintenanceMode ?? false;
  }
}
