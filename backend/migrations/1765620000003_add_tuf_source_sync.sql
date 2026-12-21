-- up migration

ALTER TABLE tracker_sources
    DROP CONSTRAINT tracker_sources_source_type_check,
    ADD COLUMN provider TEXT,
    ADD COLUMN provider_username TEXT,
    ADD COLUMN sync_status TEXT NOT NULL DEFAULT 'not_applicable'
        CHECK (sync_status IN ('not_applicable', 'awaiting_sync', 'connected', 'error')),
    ADD COLUMN last_synced_at TIMESTAMPTZ,
    ADD CONSTRAINT tracker_sources_source_type_check
        CHECK (source_type IN ('url', 'tuf_profile'));

ALTER TABLE activity_logs
    ADD COLUMN external_provider TEXT,
    ADD COLUMN external_activity_key TEXT,
    ADD COLUMN external_metric TEXT;

CREATE UNIQUE INDEX activity_logs_external_import_unique_idx
    ON activity_logs (user_id, tracker_id, external_provider, external_activity_key)
    WHERE external_provider IS NOT NULL AND external_activity_key IS NOT NULL;

INSERT INTO tracker_sources (
    tracker_id, source_url, normalized_url, source_type, provider,
    provider_username, sync_status
)
SELECT
    t.id,
    'https://takeuforward.org/profile/beginner25',
    'https://takeuforward.org/profile/beginner25',
    'tuf_profile', 'take_u_forward', 'beginner25', 'awaiting_sync'
FROM trackers AS t
WHERE t.user_id = '00000000-0000-4000-8000-000000000001'
  AND t.name = 'DSA'
  AND NOT EXISTS (
      SELECT 1 FROM tracker_sources AS ts
      WHERE ts.tracker_id = t.id
        AND ts.normalized_url = 'https://takeuforward.org/profile/beginner25'
  );

-- down migration

DROP INDEX IF EXISTS activity_logs_external_import_unique_idx;

ALTER TABLE activity_logs
    DROP COLUMN external_metric,
    DROP COLUMN external_activity_key,
    DROP COLUMN external_provider;

ALTER TABLE tracker_sources
    DROP CONSTRAINT tracker_sources_source_type_check,
    DROP COLUMN last_synced_at,
    DROP COLUMN sync_status,
    DROP COLUMN provider_username,
    DROP COLUMN provider,
    ADD CONSTRAINT tracker_sources_source_type_check CHECK (source_type = 'url');
