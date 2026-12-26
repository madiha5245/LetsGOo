const { pool } = require("../db");

const TRACKER_COLUMNS = `
    id,
    user_id,
    name,
    description,
    tracking_type,
    target_value,
    unit,
    frequency,
    scheduled_days,
    recording_method,
    reminder_time,
    colour,
    is_active,
    created_at,
    updated_at
`;

async function listSourcesForTrackers(userId, trackerIds) {
    if (trackerIds.length === 0) return new Map();

    const result = await pool.query(
        `
        SELECT ts.id, ts.tracker_id, ts.source_url, ts.normalized_url,
               ts.source_type, ts.is_enabled, ts.provider, ts.provider_username,
               ts.sync_status, ts.last_synced_at, ts.last_attempt_at, ts.last_error,
               ts.updated_at
        FROM tracker_sources AS ts
        JOIN trackers AS t ON t.id = ts.tracker_id
        WHERE t.user_id = $1 AND ts.tracker_id = ANY($2::UUID[])
        ORDER BY ts.created_at, ts.id
        `,
        [userId, trackerIds],
    );
    const sourcesByTracker = new Map();
    for (const source of result.rows) {
        const sources = sourcesByTracker.get(source.tracker_id) ?? [];
        sources.push(source);
        sourcesByTracker.set(source.tracker_id, sources);
    }
    return sourcesByTracker;
}

async function attachSources(userId, trackers) {
    const sourcesByTracker = await listSourcesForTrackers(
        userId,
        trackers.map((tracker) => tracker.id),
    );
    return trackers.map((tracker) => ({
        ...tracker,
        sources: sourcesByTracker.get(tracker.id) ?? [],
    }));
}

async function create(userId, tracker) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await client.query(
        `
        INSERT INTO trackers (
            user_id,
            name,
            description,
            tracking_type,
            target_value,
            unit,
            frequency,
            scheduled_days,
            recording_method,
            reminder_time,
            colour
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING ${TRACKER_COLUMNS}
        `,
        [
            userId,
            tracker.name,
            tracker.description,
            tracker.tracking_type,
            tracker.target_value,
            tracker.unit,
            tracker.frequency,
            tracker.scheduled_days,
            tracker.recording_method,
            tracker.reminder_time,
            tracker.colour,
        ],
        );
        const createdTracker = result.rows[0];
        for (const source of tracker.sources) {
            await client.query(
                `INSERT INTO tracker_sources (
                    tracker_id, source_url, normalized_url, source_type,
                    provider, provider_username, sync_status
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [
                    createdTracker.id,
                    source.source_url,
                    source.normalized_url,
                    source.source_type,
                    source.provider,
                    source.provider_username,
                    source.sync_status,
                ],
            );
        }
        await client.query("COMMIT");
        return (await attachSources(userId, [createdTracker]))[0];
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

async function listByUser(userId, includeArchived) {
    const result = await pool.query(
        `
        SELECT ${TRACKER_COLUMNS}
        FROM trackers
        WHERE user_id = $1
          AND ($2::BOOLEAN OR is_active = TRUE)
        ORDER BY created_at DESC, id DESC
        `,
        [userId, includeArchived],
    );

    return attachSources(userId, result.rows);
}

async function findByIdForUser(userId, trackerId) {
    const result = await pool.query(
        `
        SELECT ${TRACKER_COLUMNS}
        FROM trackers
        WHERE id = $1 AND user_id = $2
        `,
        [trackerId, userId],
    );

    const tracker = result.rows[0];
    return tracker ? (await attachSources(userId, [tracker]))[0] : null;
}

async function update(userId, trackerId, tracker) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const result = await client.query(
            `
            UPDATE trackers
            SET name = $3,
                description = $4,
                target_value = $5,
                unit = $6,
                frequency = $7,
                scheduled_days = $8,
                recording_method = $9,
                reminder_time = $10,
                colour = $11,
                updated_at = now()
            WHERE id = $1 AND user_id = $2
            RETURNING ${TRACKER_COLUMNS}
            `,
            [
                trackerId,
                userId,
                tracker.name,
                tracker.description,
                tracker.target_value,
                tracker.unit,
                tracker.frequency,
                tracker.scheduled_days,
                tracker.recording_method,
                tracker.reminder_time,
                tracker.colour,
            ],
        );

        const updatedTracker = result.rows[0];

        if (!updatedTracker) {
            await client.query("ROLLBACK");
            return null;
        }

        const existingSourcesResult = await client.query(
            `
            SELECT id, normalized_url, is_enabled
            FROM tracker_sources
            WHERE tracker_id = $1
            FOR UPDATE
            `,
            [trackerId],
        );

        const existingSources = existingSourcesResult.rows;
        const desiredUrls = tracker.sources.map(
            (source) => source.normalized_url,
        );
        const desiredUrlSet = new Set(desiredUrls);
        const existingUrlSet = new Set(
            existingSources.map((source) => source.normalized_url),
        );

        // Remove only sources explicitly removed by the user.
        for (const source of existingSources) {
           const shouldBeEnabled = desiredUrlSet.has(source.normalized_url);
        
           await client.query(
               `
               UPDATE tracker_sources
               SET is_enabled = $2,
                   updated_at = now()
               WHERE id = $1
               `,
               [source.id, shouldBeEnabled],
           );
        }

        // Insert new sources; unchanged sources retain their sync metadata.
        for (const source of tracker.sources) {
            if (!existingUrlSet.has(source.normalized_url)) {
                await client.query(
                    `
                    INSERT INTO tracker_sources (
                        tracker_id,
                        source_url,
                        normalized_url,
                        source_type,
                        provider,
                        provider_username,
                        sync_status
                    )
                    VALUES ($1, $2, $3, $4, $5, $6, $7)
                    `,
                    [
                        trackerId,
                        source.source_url,
                        source.normalized_url,
                        source.source_type,
                        source.provider,
                        source.provider_username,
                        source.sync_status,
                    ],
                );
            }
        }

        await client.query("COMMIT");

        return (await attachSources(userId, [updatedTracker]))[0];
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

async function setActive(userId, trackerId, isActive) {
    const result = await pool.query(
        `
        UPDATE trackers
        SET is_active = $3,
            updated_at = now()
        WHERE id = $1 AND user_id = $2
        RETURNING ${TRACKER_COLUMNS}
        `,
        [trackerId, userId, isActive],
    );

    const tracker = result.rows[0];
    return tracker ? (await attachSources(userId, [tracker]))[0] : null;
}

async function listSyncableSourcesForTracker(userId, trackerId, provider = null) {
    const result = await pool.query(
        `
        SELECT ts.id, ts.tracker_id, ts.source_url, ts.normalized_url,
               ts.source_type, ts.provider, ts.provider_username,
               ts.sync_status, ts.sync_cursor, ts.last_synced_at, ts.last_attempt_at
        FROM tracker_sources AS ts
        JOIN trackers AS t ON t.id = ts.tracker_id
        WHERE t.id = $1 AND t.user_id = $2
          AND ts.is_enabled = TRUE
          AND ts.provider IS NOT NULL
          AND ($3::TEXT IS NULL OR ts.provider = $3::TEXT)
        ORDER BY ts.created_at, ts.id
        `,
        [trackerId, userId, provider],
    );
    return result.rows;
}

async function findSyncableSourceForTracker(userId, trackerId, sourceId) {
    const result = await pool.query(
        `
        SELECT ts.id, ts.tracker_id, ts.source_url, ts.normalized_url,
               ts.source_type, ts.provider, ts.provider_username,
               ts.sync_status, ts.sync_cursor, ts.last_synced_at, ts.last_attempt_at
        FROM tracker_sources AS ts
        JOIN trackers AS t ON t.id = ts.tracker_id
        WHERE t.id = $1 AND t.user_id = $2 AND ts.id = $3
          AND ts.is_enabled = TRUE
          AND ts.provider IS NOT NULL
        `,
        [trackerId, userId, sourceId],
    );
    return result.rows[0] ?? null;
}

async function listTufSourcesForTracker(userId, trackerId) {
    return listSyncableSourcesForTracker(userId, trackerId, "take_u_forward");
}

async function markSourceSyncSuccess(userId, sourceId, nextCursor) {
    await pool.query(
        `
        UPDATE tracker_sources AS ts
        SET sync_status = 'connected',
            last_synced_at = now(),
            last_attempt_at = now(),
            last_error = NULL,
            sync_cursor = $3,
            updated_at = now()
        FROM trackers AS t
        WHERE ts.id = $1 AND ts.tracker_id = t.id AND t.user_id = $2
        `,
        [sourceId, userId, nextCursor],
    );
}

async function markSourceSyncFailure(userId, sourceId, errorMessage) {
    await pool.query(
        `
        UPDATE tracker_sources AS ts
        SET sync_status = 'error',
            last_attempt_at = now(),
            last_error = $3,
            updated_at = now()
        FROM trackers AS t
        WHERE ts.id = $1 AND ts.tracker_id = t.id AND t.user_id = $2
        `,
        [sourceId, userId, errorMessage],
    );
}

async function markSourceSynced(userId, sourceId, status) {
    if (status === "connected") {
        return markSourceSyncSuccess(userId, sourceId, null);
    }
    return markSourceSyncFailure(userId, sourceId, "Synchronization failed.");
}

module.exports = {
    create,
    listByUser,
    findByIdForUser,
    update,
    setActive,
    listSyncableSourcesForTracker,
    findSyncableSourceForTracker,
    listTufSourcesForTracker,
    markSourceSyncSuccess,
    markSourceSyncFailure,
    markSourceSynced,
};
