-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('High_Value_Transaction', 'Suspicious_Activity');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('High', 'Critical');

-- CreateEnum
CREATE TYPE "AlertResolutionStatus" AS ENUM ('Open', 'Resolved', 'Dismissed');

-- CreateTable
CREATE TABLE "security_alerts" (
    "alert_id" TEXT NOT NULL,
    "transaction_id" TEXT,
    "customer_id" TEXT,
    "branch_id" TEXT,
    "alert_type" "AlertType" NOT NULL,
    "severity" "AlertSeverity" NOT NULL DEFAULT 'High',
    "reason" TEXT NOT NULL,
    "resolution_status" "AlertResolutionStatus" NOT NULL DEFAULT 'Open',
    "manager_id" TEXT,
    "resolution_note" TEXT,
    "resolved_at" TIMESTAMP(3),
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "security_alerts_pkey" PRIMARY KEY ("alert_id")
);

-- CreateIndex
CREATE INDEX "security_alerts_branch_id_resolution_status_timestamp_idx" ON "security_alerts"("branch_id", "resolution_status", "timestamp");

-- CreateIndex
CREATE INDEX "security_alerts_resolution_status_idx" ON "security_alerts"("resolution_status");

-- AddForeignKey
ALTER TABLE "security_alerts" ADD CONSTRAINT "security_alerts_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("transaction_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_alerts" ADD CONSTRAINT "security_alerts_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("customer_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_alerts" ADD CONSTRAINT "security_alerts_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "managers"("manager_id") ON DELETE SET NULL ON UPDATE CASCADE;
