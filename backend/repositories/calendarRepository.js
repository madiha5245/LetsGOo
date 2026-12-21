const { pool } = require("../db");

async function listScheduledTrackers(userId, startDate, endDate, trackerId) {
    const result = await pool.query(
        `
        SELECT
            t.id,
            t.name,
            t.tracking_type,
            t.target_value,
            t.unit,
            t.frequency,
            t.scheduled_days,
            t.is_active,
            day.activity_date::DATE::TEXT AS activity_date
        FROM trackers AS t
        JOIN users AS u ON u.id = t.user_id
        CROSS JOIN LATERAL generate_series(
            $2::DATE,
            $3::DATE,
            INTERVAL '1 day'
        ) AS day(activity_date)
        WHERE t.user_id = $1
          AND t.is_active = TRUE
          AND ($4::UUID IS NULL OR t.id = $4::UUID)
          AND (
              t.frequency = 'daily'
              OR (
                  t.frequency = 'weekly'
                  AND EXTRACT(
                      ISODOW FROM (t.created_at AT TIME ZONE u.timezone)
                  )::SMALLINT = EXTRACT(ISODOW FROM day.activity_date)::SMALLINT
              )
              OR (
                  t.frequency = 'custom'
                  AND EXTRACT(ISODOW FROM day.activity_date)::SMALLINT
                      = ANY(t.scheduled_days)
              )
          )
        ORDER BY day.activity_date, t.created_at, t.id
        `,
        [userId, startDate, endDate, trackerId],
    );

    return result.rows;
}

async function listActivityForRange(userId, startDate, endDate, trackerId) {
    const result = await pool.query(
        `
        SELECT
            al.tracker_id,
            al.activity_date::TEXT AS activity_date,
            t.name,
            t.tracking_type,
            t.target_value,
            t.unit,
            t.is_active,
            COALESCE(SUM(al.quantity_value), 0) AS quantity_value,
            COALESCE(SUM(al.duration_seconds), 0) AS duration_seconds,
            BOOL_OR(al.completed) AS completed
        FROM activity_logs AS al
        JOIN trackers AS t ON t.id = al.tracker_id
        WHERE al.user_id = $1
          AND t.user_id = $1
          AND al.activity_date BETWEEN $2::DATE AND $3::DATE
          AND ($4::UUID IS NULL OR al.tracker_id = $4::UUID)
        GROUP BY
            al.tracker_id,
            al.activity_date,
            t.name,
            t.tracking_type,
            t.target_value,
            t.unit,
            t.is_active
        ORDER BY al.activity_date, t.name
        `,
        [userId, startDate, endDate, trackerId],
    );

    return result.rows;
}

module.exports = {
    listScheduledTrackers,
    listActivityForRange,
};
