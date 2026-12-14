/*
 * OPTIONAL PARTITIONING NOTICE
 *
 * The canonical schema creates trades, wallet_transactions, audit_logs and
 * candles as ordinary PostgreSQL tables. PostgreSQL does not support changing
 * an existing ordinary table into a partitioned parent with
 * `ALTER TABLE ... PARTITION BY`.
 *
 * This file intentionally performs no table conversion and creates no child
 * partitions. A production partition migration must be designed per table:
 * create a new partitioned parent with a compatible primary/unique key that
 * includes the partition key, copy data, recreate foreign keys/indexes/triggers,
 * validate row counts, then perform an atomic cutover. Do this in a maintenance
 * window after a backup. Do not run a generic conversion against live ledgers.
 */

DO $$
BEGIN
    RAISE NOTICE 'Partitioning is not enabled by this baseline schema; no changes applied.';
END;
$$;
