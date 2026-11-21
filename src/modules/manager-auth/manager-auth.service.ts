import bcrypt from "bcrypt";
import { ManagerRepository } from "./manager-auth.repository.js";
import {
  managerLoginSchema,
  createManagerSchema,
  listManagersQuerySchema,
  updateManagerSchema,
  updateManagerProfileSchema,
  managerRefreshTokenSchema,
} from "./manager-auth.schema.js";
import type {
  ManagerLoginInput,
  CreateManagerInput,
  UpdateManagerInput,
  UpdateManagerProfileInput,
  ManagerRefreshTokenInput,
} from "./manager-auth.schema.js";
import {
  generateManagerTokens,
  verifyManagerRefreshToken,
} from "../../utils/jwt.js";
import { HttpError } from "../../utils/http-error.js";
import { AUDIT_ACTIONS } from "../audit/audit.constants.js";
import type { ManagerRole, Prisma } from "../../generated/prisma/client.js";

export class ManagerAuthService {
  private managerRepo: ManagerRepository;

  constructor() {
    this.managerRepo = new ManagerRepository();
  }

  async login(data: ManagerLoginInput) {
    const validated = managerLoginSchema.parse(data);

    const manager = await this.managerRepo.findByEmail(validated.email);
    if (!manager) {
      throw new HttpError(400, "Invalid credentials");
    }

    if (!manager.isActive) {
      throw new HttpError(403, "Your account has been deactivated");
    }

    const isValidPassword = await bcrypt.compare(
      validated.password,
      manager.passwordHash,
    );
    if (!isValidPassword) {
      throw new HttpError(400, "Invalid credentials");
    }

    const tokens = generateManagerTokens({
      managerId: manager.id,
      email: manager.email,
      role: manager.role,
    });

    return {
      ...tokens,
      manager: {
        id: manager.id,
        fullName: manager.fullName,
        email: manager.email,
        role: manager.role,
      },
    };
  }

  async refreshToken(data: ManagerRefreshTokenInput) {
    const validated = managerRefreshTokenSchema.parse(data);

    const payload = verifyManagerRefreshToken(validated.refreshToken);

    const manager = await this.managerRepo.findById(payload.managerId);
    if (!manager) {
      throw new HttpError(404, "Manager not found");
    }

    if (!manager.isActive) {
      throw new HttpError(403, "Your account has been deactivated");
    }

    const tokens = generateManagerTokens({
      managerId: manager.id,
      email: manager.email,
      role: manager.role,
    });

    return tokens;
  }

  async createManager(data: CreateManagerInput, actingManagerId?: string, ipAddress?: string) {
    const validated = createManagerSchema.parse(data);

    const existing = await this.managerRepo.findByEmail(validated.email);
    if (existing) {
      throw new HttpError(400, "Email is already registered");
    }

    const branchExists = await this.managerRepo.branchExists(validated.branchId);
    if (!branchExists) {
      throw new HttpError(404, "Branch not found");
    }

    const passwordHash = await bcrypt.hash(validated.password, 12);

    const manager = await this.managerRepo.create(
      {
        branchId: validated.branchId,
        role: validated.role as ManagerRole,
        fullName: validated.fullName,
        email: validated.email,
        passwordHash,
      },
      actingManagerId
        ? {
            actorType: "Manager",
            managerId: actingManagerId,
            branchId: validated.branchId,
            actionType: AUDIT_ACTIONS.MANAGER_CREATED,
            targetType: "Manager",
            // Placeholder: the repository fills in the new manager's id atomically.
            targetId: "",
            metadata: {
              fullName: validated.fullName,
              email: validated.email,
              role: validated.role,
              branchId: validated.branchId,
            },
            ipAddress,
          }
        : undefined,
    );

    return {
      id: manager.id,
      fullName: manager.fullName,
      email: manager.email,
      role: manager.role,
      branchId: manager.branchId,
      isActive: manager.isActive,
    };
  }

  async listManagers(query: unknown) {
    const validated = listManagersQuerySchema.parse(query);

    const where: Prisma.ManagerWhereInput = {};

    if (validated.role) {
      where.role = validated.role;
    }
    if (validated.branchId) {
      where.branchId = validated.branchId;
    }
    if (validated.status) {
      where.isActive = validated.status === "Active";
    }
    if (validated.fullName) {
      where.fullName = { contains: validated.fullName, mode: "insensitive" };
    }
    if (validated.email) {
      where.email = { contains: validated.email, mode: "insensitive" };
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

    const { managers, total } = await this.managerRepo.listManagers(
      where,
      validated.page,
      validated.limit,
    );

    return {
      data: managers,
      total,
      page: validated.page,
      limit: validated.limit,
      totalPages: Math.ceil(total / validated.limit),
    };
  }

  async updateManager(
    actingManagerId: string,
    managerId: string,
    data: UpdateManagerInput,
    ipAddress?: string,
  ) {
    const validated = updateManagerSchema.parse(data);

    const manager = await this.managerRepo.findById(managerId);
    if (!manager) {
      throw new HttpError(404, "Manager not found");
    }

    if (validated.email) {
      const existing = await this.managerRepo.findByEmail(validated.email);
      if (existing && existing.id !== managerId) {
        throw new HttpError(400, "Email is already registered");
      }
    }

    if (validated.branchId) {
      const branchExists = await this.managerRepo.branchExists(validated.branchId);
      if (!branchExists) {
        throw new HttpError(404, "Branch not found");
      }
    }

    if (
      actingManagerId === managerId &&
      (validated.role === "Branch_Manager" || validated.isActive === false)
    ) {
      throw new HttpError(400, "Admin cannot remove their own admin access");
    }

    const updateData: {
      branchId?: string;
      role?: ManagerRole;
      fullName?: string;
      email?: string;
      passwordHash?: string;
      isActive?: boolean;
    } = {};

    if (validated.branchId) {
      updateData.branchId = validated.branchId;
    }
    if (validated.role) {
      updateData.role = validated.role as ManagerRole;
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
    if (validated.isActive !== undefined) {
      updateData.isActive = validated.isActive;
    }

    // Record old -> new for every changed field (never the password itself).
    const changes: Record<string, { from: string | boolean | null; to: string | boolean | null }> = {};
    for (const field of ["branchId", "role", "fullName", "email", "isActive"] as const) {
      const next = updateData[field];
      if (next !== undefined && next !== manager[field]) {
        changes[field] = { from: manager[field], to: next };
      }
    }
    if (updateData.passwordHash) {
      changes.password = { from: null, to: "changed" };
    }

    return this.managerRepo.updateManager(managerId, updateData, {
      actorType: "Manager",
      managerId: actingManagerId,
      branchId: updateData.branchId ?? manager.branchId,
      actionType: AUDIT_ACTIONS.MANAGER_UPDATED,
      targetType: "Manager",
      targetId: managerId,
      metadata: {
        ...(changes.role ? { from: String(changes.role.from), to: String(changes.role.to) } : {}),
        changes,
      },
      ipAddress,
    });
  }

  async deleteManager(actingManagerId: string, managerId: string, ipAddress?: string) {
    if (actingManagerId === managerId) {
      throw new HttpError(400, "Admin cannot delete their own account");
    }

    const manager = await this.managerRepo.findPublicById(managerId);
    if (!manager) {
      throw new HttpError(404, "Manager not found");
    }

    return this.managerRepo.deleteManager(managerId, {
      actorType: "Manager",
      managerId: actingManagerId,
      branchId: manager.branchId,
      actionType: AUDIT_ACTIONS.MANAGER_DELETED,
      targetType: "Manager",
      targetId: managerId,
      metadata: { fullName: manager.fullName, email: manager.email, role: manager.role },
      ipAddress,
    });
  }

  async getProfile(managerId: string) {
    const manager = await this.managerRepo.findById(managerId);
    if (!manager) {
      throw new HttpError(404, "Manager not found");
    }

    return {
      id: manager.id,
      fullName: manager.fullName,
      email: manager.email,
      role: manager.role,
      branchId: manager.branchId,
      isActive: manager.isActive,
      createdAt: manager.createdAt,
    };
  }

  async updateProfile(managerId: string, data: UpdateManagerProfileInput) {
    const validated = updateManagerProfileSchema.parse(data);

    const manager = await this.managerRepo.findById(managerId);
    if (!manager) {
      throw new HttpError(404, "Manager not found");
    }

    const isValidPassword = await bcrypt.compare(
      validated.currentPassword,
      manager.passwordHash,
    );
    if (!isValidPassword) {
      throw new HttpError(400, "Current password is incorrect");
    }

    const updateData: { fullName?: string; passwordHash?: string } = {};

    if (validated.fullName) {
      updateData.fullName = validated.fullName;
    }

    if (validated.newPassword) {
      updateData.passwordHash = await bcrypt.hash(validated.newPassword, 12);
    }

    if (Object.keys(updateData).length === 0) {
      throw new HttpError(400, "No fields to update");
    }

    const updated = await this.managerRepo.updateProfile(managerId, updateData);

    return {
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      role: updated.role,
    };
  }
}
