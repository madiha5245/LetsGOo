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

async function importTufSubmissionDays(userId, trackerId, sourceId, username, contributions) {
    if (contributions.length === 0) return [];
    const values = [];
    const placeholders = contributions.map((contribution, index) => {
        const offset = index * 7;
        values.push(
            userId,
            trackerId,
            contribution.date,
            contribution.count,
            `Take U Forward submissions for ${username}.`,
            "take_u_forward",
            `${sourceId}:${contribution.date}`,
        );
        return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, 'automatic', $${offset + 6}, $${offset + 7}, 'submission_count')`;
    });
    const result = await pool.query(
        `
        INSERT INTO activity_logs (
            user_id, tracker_id, activity_date, quantity_value, notes,
            entry_source, external_provider, external_activity_key, external_metric
        ) VALUES ${placeholders.join(",")}
        ON CONFLICT (user_id, tracker_id, external_provider, external_activity_key)
            WHERE external_provider IS NOT NULL AND external_activity_key IS NOT NULL
            DO NOTHING
        RETURNING ${ACTIVITY_COLUMNS}
        `,
        values,
    );
    return result.rows;
}

module.exports = {
    findTrackerForUser,
    create,
    listByUser,
    importTufSubmissionDays,
};
