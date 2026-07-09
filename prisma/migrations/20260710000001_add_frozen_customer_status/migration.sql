-- Merge the account freeze state into the customer status lifecycle.
-- Step 1: add the new 'Frozen' value to CustomerStatus. It must be committed in
-- its own migration before any statement can reference it (Postgres restriction).
ALTER TYPE "CustomerStatus" ADD VALUE IF NOT EXISTS 'Frozen';
