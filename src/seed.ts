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

async function seedSystemSettings(managerId: string) {
  const settings = await prisma.systemSetting.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      maintenanceMode: false,
      defaultDailyCountLimit: 5,
      defaultDailyAmountLimit: 1000,
      maxAmountPerTransaction: 1000,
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
