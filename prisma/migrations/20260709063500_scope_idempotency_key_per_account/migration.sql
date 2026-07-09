-- DropIndex
DROP INDEX "transactions_idempotency_key_key";

-- CreateIndex
CREATE UNIQUE INDEX "transactions_account_id_idempotency_key_key" ON "transactions"("account_id", "idempotency_key");
