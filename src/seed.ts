import "dotenv/config";
import bcrypt from "bcrypt";
import prisma from "./prisma/client.js";

const SUPER_ADMIN = {
  email: "admin@mbank.com",
  password: "Admin@123",
  fullName: "Super Admin",
  role: "Admin" as const,
};

async function main() {
  console.log("🌱 Starting database seeding...\n");

  // ─── 1. Ensure a default branch exists ─────────────

  let branch = await prisma.branch.findFirst();
  if (!branch) {
    branch = await prisma.branch.create({
      data: { name: "Main Branch", address: "Headquarters" },
    });
    console.log(`✅ Created default branch: "${branch.name}" (${branch.id})`);
  } else {
    console.log(`ℹ️  Branch already exists: "${branch.name}" (${branch.id})`);
  }

  // ─── 1b. Ensure account tiers exist ────────────────

  await seedTiers();

  // ─── 2. Create super admin manager ────────────────

  const existing = await prisma.manager.findFirst({
    where: {
      email: {
        equals: SUPER_ADMIN.email,
        mode: "insensitive",
      },
    },
  });

  if (existing) {
    console.log(`ℹ️  Super admin already exists: ${existing.email}\n`);
    await seedSystemSettings(existing.id);
    console.log("🌱 Seeding complete (no changes needed).");
    return;
  }

  const passwordHash = await bcrypt.hash(SUPER_ADMIN.password, 12);

  const admin = await prisma.manager.create({
    data: {
      branchId: branch.id,
      role: SUPER_ADMIN.role,
      fullName: SUPER_ADMIN.fullName,
      email: SUPER_ADMIN.email,
      passwordHash,
      isActive: true,
    },
  });

  console.log(`✅ Super admin created successfully!`);
  console.log(`   ID:       ${admin.id}`);
  console.log(`   Name:     ${admin.fullName}`);
  console.log(`   Email:    ${admin.email}`);
  console.log(`   Role:     ${admin.role}`);
  console.log(`   Branch:   ${branch.name}`);
  console.log();
  console.log(`🔑 Default credentials:`);
  console.log(`   Email:    ${SUPER_ADMIN.email}`);
  console.log(`   Password: ${SUPER_ADMIN.password}`);
  console.log();
  console.log("⚠️  Please change the password after first login!");
  await seedSystemSettings(admin.id);
  console.log("\n🌱 Seeding complete.");
}

/**
 * Seed the account-tier ladder used by automated tier evaluation. Each tier's
 * qualifying_* thresholds define what a customer must reach to be auto-upgraded
 * into it. Ordered entry → premium by qualifying deposit volume.
 */
async function seedTiers() {
  const tiers = [
    {
      name: "Standard",
      maxDailyAmount: 1000,
      maxDailyCount: 5,
      requiresStepUpAuth: false,
      qualifyingDepositVolume: 0,
      qualifyingAccountDays: 0,
      qualifyingTxCount: 0,
    },
    {
      name: "Gold",
      maxDailyAmount: 10000,
      maxDailyCount: 20,
      requiresStepUpAuth: false,
      qualifyingDepositVolume: 5000,
      qualifyingAccountDays: 30,
      qualifyingTxCount: 10,
    },
    {
      name: "Platinum",
      maxDailyAmount: 100000,
      maxDailyCount: 100,
      requiresStepUpAuth: true,
      qualifyingDepositVolume: 50000,
      qualifyingAccountDays: 90,
      qualifyingTxCount: 50,
    },
  ];

  for (const tier of tiers) {
    const existing = await prisma.accountTier.findFirst({ where: { name: tier.name } });
    if (existing) {
      await prisma.accountTier.update({ where: { id: existing.id }, data: tier });
    } else {
      await prisma.accountTier.create({ data: tier });
    }
  }

  console.log(`✅ Account tiers ready: ${tiers.map((t) => t.name).join(", ")}`);
}

async function seedSystemSettings(managerId: string) {
  const settings = await prisma.systemSetting.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      maintenanceMode: false,
      defaultDailyCountLimit: 5,
      defaultDailyAmountLimit: 1000,
      // 0 = no global per-transaction cap by default (per-tier daily limits still apply);
      // an admin can set a real ceiling via PATCH /api/manager/system-settings.
      maxAmountPerTransaction: 0,
      workingHoursStart: new Date("1970-01-01T09:00:00.000Z"),
      workingHoursEnd: new Date("1970-01-01T17:00:00.000Z"),
      noticeAnnouncement: null,
      updatedBy: managerId,
    },
    update: {},
  });

  console.log(`✅ System settings ready: setting_id=${settings.id}`);
}

main()
  .catch((error) => {
    console.error("❌ Seeding failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
