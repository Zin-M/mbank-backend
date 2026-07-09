-- CreateTable
CREATE TABLE "system_settings" (
    "setting_id" INTEGER NOT NULL DEFAULT 1,
    "maintenance_mode" BOOLEAN NOT NULL DEFAULT false,
    "default_daily_count_limit" INTEGER NOT NULL DEFAULT 5,
    "default_daily_amount_limit" DECIMAL(65,30) NOT NULL DEFAULT 1000,
    "max_amount_per_transaction" DECIMAL(65,30) NOT NULL DEFAULT 1000,
    "working_hours_start" TIME(0) NOT NULL DEFAULT '09:00:00',
    "working_hours_end" TIME(0) NOT NULL DEFAULT '17:00:00',
    "notice_announcement" TEXT,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("setting_id"),
    CONSTRAINT "system_settings_singleton_check" CHECK ("setting_id" = 1)
);

-- Seed singleton row
INSERT INTO "system_settings" ("setting_id")
VALUES (1)
ON CONFLICT ("setting_id") DO NOTHING;

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "managers"("manager_id") ON DELETE SET NULL ON UPDATE CASCADE;
