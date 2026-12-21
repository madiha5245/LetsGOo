-- up migration

ALTER TABLE trackers
    ADD COLUMN recording_method TEXT NOT NULL DEFAULT 'manual'
        CHECK (recording_method IN ('manual', 'automatic', 'notification')),
    ADD COLUMN reminder_time TIME;

UPDATE trackers
SET unit = 'minutes'
WHERE tracking_type = 'duration' AND unit IS NULL;

ALTER TABLE trackers
    DROP CONSTRAINT trackers_quantity_unit_required,
    ADD CONSTRAINT trackers_unit_required
        CHECK (
            (
                tracking_type = 'quantity'
                AND NULLIF(BTRIM(unit), '') IS NOT NULL
            )
            OR (
                tracking_type = 'duration'
                AND unit IN ('minutes', 'hours')
            )
            OR (
                tracking_type = 'completion'
                AND unit IS NULL
            )
        ),
    ADD CONSTRAINT trackers_completion_target
        CHECK (
            tracking_type <> 'completion'
            OR target_value = 1
        );

ALTER TABLE activity_logs
    ADD COLUMN entry_source TEXT NOT NULL DEFAULT 'manual'
        CHECK (entry_source IN ('manual', 'automatic', 'notification'));

-- down migration

ALTER TABLE activity_logs
    DROP COLUMN entry_source;

UPDATE trackers
SET unit = NULL
WHERE tracking_type = 'duration';

ALTER TABLE trackers
    DROP CONSTRAINT trackers_completion_target,
    DROP CONSTRAINT trackers_unit_required,
    DROP CONSTRAINT trackers_quantity_unit_required,
    ADD CONSTRAINT trackers_quantity_unit_required
        CHECK (
            (tracking_type = 'quantity' AND NULLIF(BTRIM(unit), '') IS NOT NULL)
            OR (tracking_type <> 'quantity' AND unit IS NULL)
        );

ALTER TABLE trackers
    DROP COLUMN reminder_time,
    DROP COLUMN recording_method;
