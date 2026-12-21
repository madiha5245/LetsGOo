-- up migration

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name TEXT NOT NULL,
    email TEXT,
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_email_unique_idx
    ON users (LOWER(email))
    WHERE email IS NOT NULL;

CREATE TABLE trackers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    description TEXT,
    tracking_type TEXT NOT NULL
        CHECK (tracking_type IN ('completion', 'quantity', 'duration')),
    target_value NUMERIC(12, 3) NOT NULL CHECK (target_value > 0),
    unit TEXT,
    frequency TEXT NOT NULL
        CHECK (frequency IN ('daily', 'weekly', 'custom')),
    scheduled_days SMALLINT[],
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT trackers_quantity_unit_required
        CHECK (
            (tracking_type = 'quantity' AND NULLIF(BTRIM(unit), '') IS NOT NULL)
            OR (tracking_type <> 'quantity' AND unit IS NULL)
        ),
    CONSTRAINT trackers_scheduled_days_valid
        CHECK (
            scheduled_days IS NULL
            OR (
                CARDINALITY(scheduled_days) > 0
                AND scheduled_days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::SMALLINT[]
            )
        ),
    CONSTRAINT trackers_custom_frequency_schedule
        CHECK (
            (frequency = 'custom' AND scheduled_days IS NOT NULL)
            OR (frequency <> 'custom' AND scheduled_days IS NULL)
        ),
    UNIQUE (user_id, id)
);

CREATE INDEX trackers_user_active_idx
    ON trackers (user_id, is_active, created_at);

CREATE TABLE activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    tracker_id UUID NOT NULL,
    activity_date DATE NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed BOOLEAN,
    quantity_value NUMERIC(12, 3),
    duration_seconds INTEGER,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT activity_logs_tracker_owner_fk
        FOREIGN KEY (user_id, tracker_id)
        REFERENCES trackers(user_id, id)
        ON DELETE RESTRICT,
    CONSTRAINT activity_logs_single_measurement
        CHECK (
            (
                (completed IS NOT NULL)::INTEGER
                + (quantity_value IS NOT NULL)::INTEGER
                + (duration_seconds IS NOT NULL)::INTEGER
            ) = 1
        ),
    CONSTRAINT activity_logs_quantity_positive
        CHECK (quantity_value IS NULL OR quantity_value > 0),
    CONSTRAINT activity_logs_duration_positive
        CHECK (duration_seconds IS NULL OR duration_seconds > 0)
);

CREATE INDEX activity_logs_user_date_idx
    ON activity_logs (user_id, activity_date);

CREATE INDEX activity_logs_user_tracker_date_idx
    ON activity_logs (user_id, tracker_id, activity_date);

INSERT INTO users (id, display_name, email, timezone)
VALUES (
    '00000000-0000-4000-8000-000000000001',
    'Development User',
    NULL,
    'Asia/Kolkata'
)
ON CONFLICT (id) DO NOTHING;

-- down migration

DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS trackers;
DROP TABLE IF EXISTS users;
