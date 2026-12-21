-- up migration

ALTER TABLE trackers
    ADD COLUMN colour TEXT NOT NULL DEFAULT '#2563EB'
        CHECK (colour ~ '^#[0-9A-Fa-f]{6}$');

CREATE TABLE tracker_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tracker_id UUID NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
    source_url TEXT NOT NULL,
    normalized_url TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'url' CHECK (source_type = 'url'),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tracker_id, normalized_url)
);

CREATE INDEX tracker_sources_tracker_idx ON tracker_sources (tracker_id);

-- down migration

DROP TABLE IF EXISTS tracker_sources;

ALTER TABLE trackers
    DROP COLUMN colour;
