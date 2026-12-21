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
        WITH activity_streams AS (
            SELECT
                al.tracker_id,
                al.activity_date,
                COALESCE(
                    al.source_id::TEXT,
                    CASE
                        WHEN al.entry_source = 'manual' THEN 'manual'
                        ELSE COALESCE(al.external_provider, al.entry_source) || ':orphaned'
                    END
                ) AS stream_key,
                al.entry_source,
                COALESCE(SUM(al.quantity_value), 0) AS stream_quantity_value,
                COALESCE(SUM(al.duration_seconds), 0) AS stream_duration_seconds,
                (ARRAY_AGG(
                    al.completed
                    ORDER BY al.occurred_at DESC NULLS LAST, al.created_at DESC, al.id DESC
                ) FILTER (WHERE al.completed IS NOT NULL))[1] AS stream_completed
            FROM activity_logs AS al
            JOIN trackers AS t ON t.id = al.tracker_id
            WHERE al.user_id = $1
              AND t.user_id = $1
              AND al.activity_date BETWEEN $2::DATE AND $3::DATE
              AND ($4::UUID IS NULL OR al.tracker_id = $4::UUID)
            GROUP BY
                al.tracker_id,
                al.activity_date,
                COALESCE(
                    al.source_id::TEXT,
                    CASE
                        WHEN al.entry_source = 'manual' THEN 'manual'
                        ELSE COALESCE(al.external_provider, al.entry_source) || ':orphaned'
                    END
                ),
                al.entry_source
        )
        SELECT
            s.tracker_id,
            s.activity_date::TEXT AS activity_date,
            t.name,
            t.tracking_type,
            t.target_value,
            t.unit,
            t.is_active,
            CASE
                WHEN t.quantity_aggregation = 'sum_all'
                    THEN COALESCE(SUM(s.stream_quantity_value), 0)
                ELSE COALESCE(SUM(s.stream_quantity_value) FILTER (WHERE s.entry_source = 'manual'), 0)
                   + COALESCE(MAX(s.stream_quantity_value) FILTER (WHERE s.entry_source <> 'manual'), 0)
            END AS quantity_value,
            COALESCE(SUM(s.stream_duration_seconds), 0) AS duration_seconds,
            BOOL_OR(s.stream_completed) AS completed
        FROM activity_streams AS s
        JOIN trackers AS t ON t.id = s.tracker_id
        GROUP BY
            s.tracker_id,
            s.activity_date,
            t.name,
            t.tracking_type,
            t.target_value,
            t.unit,
            t.is_active,
            t.quantity_aggregation
        ORDER BY s.activity_date, t.name
        `,
        [userId, startDate, endDate, trackerId],
    );

    return result.rows;
}

module.exports = {
    listScheduledTrackers,
    listActivityForRange,
};
