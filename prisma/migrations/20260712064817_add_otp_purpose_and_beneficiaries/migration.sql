-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('Registration', 'StepUp');

-- AlterTable
ALTER TABLE "otps" ADD COLUMN     "purpose" "OtpPurpose" NOT NULL DEFAULT 'Registration';

-- AlterTable
ALTER TABLE "system_settings" ALTER COLUMN "working_hours_start" SET DEFAULT '09:00:00'::time,
ALTER COLUMN "working_hours_end" SET DEFAULT '17:00:00'::time;

-- CreateTable
CREATE TABLE "beneficiaries" (
    "beneficiary_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "beneficiaries_pkey" PRIMARY KEY ("beneficiary_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "beneficiaries_customer_id_account_id_key" ON "beneficiaries"("customer_id", "account_id");

-- AddForeignKey
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("customer_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("account_id") ON DELETE CASCADE ON UPDATE CASCADE;
