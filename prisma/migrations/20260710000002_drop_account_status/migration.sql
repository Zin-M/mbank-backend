-- Step 2: carry any existing freeze state over to the customer, then remove the
-- now-redundant account status column and its enum type.

-- Preserve freeze state: a frozen account makes its (active) customer Frozen.
UPDATE "customers" c
SET "status" = 'Frozen'
FROM "accounts" a
WHERE a."customer_id" = c."customer_id"
  AND a."status" = 'Frozen'
  AND c."status" = 'Active';

-- Drop the account-level status; freeze now lives on the customer.
ALTER TABLE "accounts" DROP COLUMN "status";

DROP TYPE "AccountStatus";
