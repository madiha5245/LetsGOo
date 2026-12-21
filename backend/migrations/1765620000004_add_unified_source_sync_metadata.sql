-- up migration

ALTER TABLE trackers
    ADD COLUMN quantity_aggregation TEXT NOT NULL DEFAULT 'manual_plus_max_source'
        CHECK (quantity_aggregation IN ('manual_plus_max_source', 'sum_all'));

ALTER TABLE tracker_sources
    ADD COLUMN last_error TEXT,
    ADD COLUMN last_attempt_at TIMESTAMPTZ,
    ADD COLUMN sync_cursor TEXT,
    ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE activity_logs
    ADD COLUMN source_id UUID REFERENCES tracker_sources(id) ON DELETE SET NULL,
    ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX activity_logs_source_id_idx
    ON activity_logs (source_id)
    WHERE source_id IS NOT NULL;

-- Backfill source_id for existing TUF imports whose external_activity_key
-- uses the '<source_uuid>:<YYYY-MM-DD>' format.
UPDATE activity_logs AS al
SET source_id = ts.id
FROM tracker_sources AS ts
WHERE al.source_id IS NULL
  AND al.external_provider = 'take_u_forward'
  AND al.external_activity_key ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}:'
  AND split_part(al.external_activity_key, ':', 1) = ts.id::TEXT
  AND al.tracker_id = ts.tracker_id
  AND ts.provider = 'take_u_forward';

-- down migration
-- WARNING: Rolling back drops sync metadata columns (last_error,
-- last_attempt_at, sync_cursor, updated_at), tracker quantity_aggregation,
-- and activity_logs.source_id provenance links. Imported activity_logs rows
-- themselves and their external_provider/external_activity_key values are kept.

DROP INDEX IF EXISTS activity_logs_source_id_idx;

ALTER TABLE activity_logs
    DROP COLUMN updated_at,
    DROP COLUMN source_id;

ALTER TABLE tracker_sources
    DROP COLUMN updated_at,
    DROP COLUMN sync_cursor,
    DROP COLUMN last_attempt_at,
    DROP COLUMN last_error;

ALTER TABLE trackers
    DROP COLUMN quantity_aggregation;
