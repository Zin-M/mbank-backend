-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'PasswordReset';

-- AlterTable
ALTER TABLE "system_settings" ALTER COLUMN "working_hours_start" SET DEFAULT '09:00:00'::time,
ALTER COLUMN "working_hours_end" SET DEFAULT '17:00:00'::time;
