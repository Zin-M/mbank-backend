-- AlterTable
ALTER TABLE "system_settings" ADD COLUMN     "high_value_alert_threshold" DECIMAL(65,30) NOT NULL DEFAULT 10000,
ALTER COLUMN "working_hours_start" SET DEFAULT '09:00:00'::time,
ALTER COLUMN "working_hours_end" SET DEFAULT '17:00:00'::time;
