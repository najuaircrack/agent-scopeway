-- Phase 1 (Expand): Backward-compatible additive migration.
-- Safe while the previous application version is still serving traffic.

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS currency_code CHAR(3);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_invoices_owner_created
  ON invoices (owner_id, created_at DESC);

-- Phase 2 (Backfill in bounded batches via worker, outside this DDL file).
-- Phase 3 (Contract in a follow-up deploy once all rows are populated):
--   ALTER TABLE invoices ADD CONSTRAINT chk_currency_code CHECK (currency_code IS NOT NULL) NOT VALID;
--   ALTER TABLE invoices VALIDATE CONSTRAINT chk_currency_code;
