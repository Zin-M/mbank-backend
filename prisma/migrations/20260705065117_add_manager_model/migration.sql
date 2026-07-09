-- CreateEnum
CREATE TYPE "ManagerRole" AS ENUM ('Admin', 'Branch_Manager');

-- CreateTable
CREATE TABLE "managers" (
    "manager_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "role" "ManagerRole" NOT NULL DEFAULT 'Branch_Manager',
    "full_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "managers_pkey" PRIMARY KEY ("manager_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "managers_email_key" ON "managers"("email");

-- AddForeignKey
ALTER TABLE "managers" ADD CONSTRAINT "managers_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("branch_id") ON DELETE RESTRICT ON UPDATE CASCADE;
