-- Store money as exact NUMERIC values with two decimal places.
ALTER TABLE "transactions"
  ALTER COLUMN "amount" TYPE NUMERIC(18, 2)
  USING ROUND("amount"::numeric, 2);

ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_amount_positive" CHECK ("amount" > 0);

ALTER TABLE "transactions"
  ALTER COLUMN "created_at" SET DEFAULT CURRENT_TIMESTAMP;

-- Seed rows used explicit SERIAL ids, so advance sequences past the max id.
SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT MAX(id) FROM "users"));
SELECT setval(pg_get_serial_sequence('accounts', 'id'), (SELECT MAX(id) FROM "accounts"));
SELECT setval(pg_get_serial_sequence('transactions', 'id'), (SELECT MAX(id) FROM "transactions"));

CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");
CREATE INDEX "transactions_account_from_idx" ON "transactions"("account_from");
CREATE INDEX "transactions_account_to_idx" ON "transactions"("account_to");
CREATE INDEX "transactions_parent_id_idx" ON "transactions"("parent_id");
