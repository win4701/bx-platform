/*
 * OPTIONAL PARTITIONING NOTICE — BXS / BLOXIO ENTERPRISE
 *
 * Baseline tables (trades, wallet_transactions, audit_logs, candles) are
 * created as standard PostgreSQL tables. PostgreSQL does not support
 * in-place conversion via `ALTER TABLE ... PARTITION BY`.
 *
 * Recommended partition keys & unique constraints for cutover:
 *   - trades:              RANGE (created_at) — include created_at in unique keys
 *   - wallet_transactions: RANGE (created_at) — preserve immutability triggers & tx_id uniqueness
 *   - audit_logs:          RANGE (created_at) — include created_at in primary/unique keys
 *   - candles:             RANGE (ts)         — include ts in (pair, timeframe, ts) unique key
 *
 * Cutover checklist (inside maintenance window after verified backup):
 *   1. Create <table_name>_part (PARTITION BY RANGE) + default & period partitions.
 *   2. Backfill historical rows in batches and verify row counts + ledger sums.
 *   3. Recreate indexes, foreign keys, and triggers on the partitioned parent.
 *   4. Acquire brief lock and atomically swap table names (RENAME) + update FKs.
 *   5. Run ANALYZE on the partitioned parent and monitor pg_stat_activity.
 */

DO $$
BEGIN
    RAISE NOTICE 'BXS partitioning guard: no live table conversions or partition changes applied.';
END;
$$;
