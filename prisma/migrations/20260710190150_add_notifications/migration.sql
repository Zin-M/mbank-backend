-- CreateEnum
CREATE TYPE "NotificationRecipientType" AS ENUM ('Manager', 'Customer');

-- AlterTable
ALTER TABLE "system_settings" ALTER COLUMN "working_hours_start" SET DEFAULT '09:00:00'::time,
ALTER COLUMN "working_hours_end" SET DEFAULT '17:00:00'::time;

-- CreateTable
CREATE TABLE "notifications" (
    "notification_id" TEXT NOT NULL,
    "recipient_type" "NotificationRecipientType" NOT NULL,
    "manager_id" TEXT,
    "customer_id" TEXT,
    "branch_id" TEXT,
    "event_type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "metadata" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("notification_id")
);

-- CreateIndex
CREATE INDEX "notifications_manager_id_is_read_created_at_idx" ON "notifications"("manager_id", "is_read", "created_at");

-- CreateIndex
CREATE INDEX "notifications_customer_id_is_read_created_at_idx" ON "notifications"("customer_id", "is_read", "created_at");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "managers"("manager_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("customer_id") ON DELETE CASCADE ON UPDATE CASCADE;
