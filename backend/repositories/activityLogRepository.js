const { pool } = require("../db");

const ACTIVITY_COLUMNS = `
    id,
    user_id,
    tracker_id,
    activity_date::TEXT AS activity_date,
    occurred_at,
    completed,
    quantity_value,
    duration_seconds,
    notes,
    entry_source,
    created_at
`;

async function findTrackerForUser(userId, trackerId) {
    const result = await pool.query(
        `
        SELECT id, tracking_type, is_active
        FROM trackers
        WHERE id = $1 AND user_id = $2
        `,
        [trackerId, userId],
    );

    return result.rows[0] ?? null;
}

async function create(userId, input, measurement, entrySource) {
    const result = await pool.query(
        `
        INSERT INTO activity_logs (
            user_id,
            tracker_id,
            activity_date,
            occurred_at,
            completed,
            quantity_value,
            duration_seconds,
            notes,
            entry_source
        )
        VALUES (
            $1,
            $2,
            $3,
            COALESCE($4::TIMESTAMPTZ, now()),
            $5,
            $6,
            $7,
            $8,
            $9
        )
        RETURNING ${ACTIVITY_COLUMNS}
        `,
        [
            userId,
            input.tracker_id,
            input.activity_date,
            input.occurred_at,
            measurement.completed,
            measurement.quantity_value,
            measurement.duration_seconds,
            input.notes,
            entrySource,
        ],
    );

    return result.rows[0];
}

async function listByUser(userId, filters) {
    const result = await pool.query(
        `
        SELECT ${ACTIVITY_COLUMNS}
        FROM activity_logs
        WHERE user_id = $1
          AND ($2::UUID IS NULL OR tracker_id = $2::UUID)
          AND ($3::DATE IS NULL OR activity_date >= $3::DATE)
          AND ($4::DATE IS NULL OR activity_date <= $4::DATE)
        ORDER BY activity_date DESC, occurred_at DESC, created_at DESC
        `,
        [
            userId,
            filters.tracker_id,
            filters.start_date,
            filters.end_date,
        ],
    );

    return result.rows;
}

async function upsertExternalActivities(userId, trackerId, sourceId, provider, records) {
    if (records.length === 0) return { inserted: 0, updated: 0 };

    const values = [];
    const placeholders = records.map((record, index) => {
        const offset = index * 12;
        values.push(
            userId,
            trackerId,
            sourceId,
            record.activityDate,
            record.occurredAt ?? null,
            record.completed ?? null,
            record.quantityValue ?? null,
            record.durationSeconds ?? null,
            record.notes ?? null,
            provider,
            record.externalActivityKey,
            record.externalMetric,
        );
        return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, COALESCE($${offset + 5}::TIMESTAMPTZ, now()), $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9}, 'automatic', $${offset + 10}, $${offset + 11}, $${offset + 12})`;
    });

    const result = await pool.query(
        `
        INSERT INTO activity_logs (
            user_id,
            tracker_id,
            source_id,
            activity_date,
            occurred_at,
            completed,
            quantity_value,
            duration_seconds,
            notes,
            entry_source,
            external_provider,
            external_activity_key,
            external_metric
        ) VALUES ${placeholders.join(",")}
        ON CONFLICT (user_id, tracker_id, external_provider, external_activity_key)
            WHERE external_provider IS NOT NULL AND external_activity_key IS NOT NULL
        DO UPDATE SET
            source_id = EXCLUDED.source_id,
            activity_date = EXCLUDED.activity_date,
            completed = EXCLUDED.completed,
            quantity_value = EXCLUDED.quantity_value,
            duration_seconds = EXCLUDED.duration_seconds,
            notes = EXCLUDED.notes,
            external_metric = EXCLUDED.external_metric,
            updated_at = now()
        WHERE activity_logs.completed IS DISTINCT FROM EXCLUDED.completed
           OR activity_logs.quantity_value IS DISTINCT FROM EXCLUDED.quantity_value
           OR activity_logs.duration_seconds IS DISTINCT FROM EXCLUDED.duration_seconds
           OR activity_logs.activity_date IS DISTINCT FROM EXCLUDED.activity_date
           OR activity_logs.source_id IS DISTINCT FROM EXCLUDED.source_id
           OR activity_logs.external_metric IS DISTINCT FROM EXCLUDED.external_metric
           OR activity_logs.notes IS DISTINCT FROM EXCLUDED.notes
        RETURNING (xmax = 0) AS inserted
        `,
        values,
    );

    let inserted = 0;
    let updated = 0;
    for (const row of result.rows) {
        if (row.inserted) {
            inserted += 1;
        } else {
            updated += 1;
        }
    }

    return { inserted, updated };
}

async function importTufSubmissionDays(userId, trackerId, sourceId, username, contributions) {
    const records = contributions.map((contribution) => ({
        externalActivityKey: `${sourceId}:${contribution.date}`,
        externalMetric: "submission_count",
        activityDate: contribution.date,
        occurredAt: null,
        completed: null,
        quantityValue: contribution.count,
        durationSeconds: null,
        notes: `Take U Forward submissions for ${username}.`,
    }));
    return upsertExternalActivities(userId, trackerId, sourceId, "take_u_forward", records);
}

module.exports = {
    findTrackerForUser,
    create,
    listByUser,
    upsertExternalActivities,
    importTufSubmissionDays,
};
