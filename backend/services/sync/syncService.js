const HttpError = require("../../errors/httpError");
const trackerRepository = require("../../repositories/trackerRepository");
const activityLogRepository = require("../../repositories/activityLogRepository");
const { getAdapter } = require("./adapterRegistry");

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SYNC_TIMEOUT_MS = 15000;

function assertValidUuid(value, fieldName) {
    if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
        throw new HttpError(400, `${fieldName} must be a valid UUID.`);
    }
}

function isValidDateString(value) {
    if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return (
        parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 &&
        parsed.getUTCDate() === day
    );
}

function validateNormalizedRecord(record, trackingType) {
    if (!record || typeof record !== "object") {
        throw new HttpError(502, "Adapter returned an invalid activity record.");
    }
    if (typeof record.externalActivityKey !== "string" || !record.externalActivityKey.trim()) {
        throw new HttpError(502, "Adapter activity record is missing externalActivityKey.");
    }
    if (typeof record.externalMetric !== "string" || !record.externalMetric.trim()) {
        throw new HttpError(502, "Adapter activity record is missing externalMetric.");
    }
    if (!isValidDateString(record.activityDate)) {
        throw new HttpError(502, "Adapter activity record has an invalid activityDate.");
    }

    const measurementCount =
        (record.completed !== null && record.completed !== undefined ? 1 : 0) +
        (record.quantityValue !== null && record.quantityValue !== undefined ? 1 : 0) +
        (record.durationSeconds !== null && record.durationSeconds !== undefined ? 1 : 0);
    if (measurementCount !== 1) {
        throw new HttpError(502, "Adapter activity record must contain exactly one measurement.");
    }

    if (trackingType === "completion" && typeof record.completed !== "boolean") {
        throw new HttpError(400, "Adapter record measurement does not match completion tracker.");
    }
    if (
        trackingType === "quantity" &&
        (!Number.isFinite(Number(record.quantityValue)) || Number(record.quantityValue) <= 0)
    ) {
        throw new HttpError(400, "Adapter record measurement does not match quantity tracker.");
    }
    if (
        trackingType === "duration" &&
        (!Number.isInteger(Number(record.durationSeconds)) || Number(record.durationSeconds) <= 0)
    ) {
        throw new HttpError(400, "Adapter record measurement does not match duration tracker.");
    }
}

function sanitizeSyncError(error, provider) {
    if (error instanceof HttpError) return error.message;
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
        return `Synchronization timed out for ${provider}.`;
    }
    if (provider === "take_u_forward") {
        return "Unable to synchronize Take U Forward activity.";
    }
    return "Unable to synchronize external source activity.";
}

async function syncSingleSource(userId, tracker, source, deps = {}) {
    const resolveAdapter = deps.getAdapter ?? getAdapter;
    const upsertActivities =
        deps.upsertExternalActivities ?? activityLogRepository.upsertExternalActivities;
    const markSuccess = deps.markSourceSyncSuccess ?? trackerRepository.markSourceSyncSuccess;
    const markFailure = deps.markSourceSyncFailure ?? trackerRepository.markSourceSyncFailure;

    const adapter = resolveAdapter(source.provider);
    if (!adapter) {
        const message = "No synchronization adapter is available for this source.";
        await markFailure(userId, source.id, message);
        return {
            source_id: source.id,
            provider: source.provider,
            status: "error",
            error: message,
            imported: 0,
            updated: 0,
            unchanged: 0,
        };
    }

    if (!adapter.supportedTrackingTypes.includes(tracker.tracking_type)) {
        const message =
            source.provider === "take_u_forward"
                ? "Take U Forward submission imports require a quantity tracker."
                : `This source does not support ${tracker.tracking_type} trackers.`;
        await markFailure(userId, source.id, message);
        return {
            source_id: source.id,
            provider: source.provider,
            status: "error",
            error: message,
            statusCode: 400,
            imported: 0,
            updated: 0,
            unchanged: 0,
        };
    }

    try {
        const { records, nextCursor } = await adapter.fetchActivities(source, {
            cursor: source.sync_cursor ?? null,
            signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
        });

        for (const record of records) {
            validateNormalizedRecord(record, tracker.tracking_type);
        }

        const counts = await upsertActivities(
            userId,
            tracker.id,
            source.id,
            adapter.provider,
            records,
        );
        const imported = counts.inserted ?? 0;
        const updated = counts.updated ?? 0;
        const unchanged = Math.max(0, records.length - imported - updated);

        await markSuccess(userId, source.id, nextCursor ?? source.sync_cursor ?? null);

        return {
            source_id: source.id,
            provider: adapter.provider,
            status: "connected",
            metric: adapter.metric ?? null,
            imported,
            updated,
            unchanged,
        };
    } catch (error) {
        const message = sanitizeSyncError(error, source.provider);
        await markFailure(userId, source.id, message);
        return {
            source_id: source.id,
            provider: source.provider,
            status: "error",
            error: message,
            statusCode: error instanceof HttpError ? error.status : 502,
            imported: 0,
            updated: 0,
            unchanged: 0,
        };
    }
}

async function syncTrackerSources(userId, trackerId, options = {}, deps = {}) {
    assertValidUuid(trackerId, "tracker_id");
    if (options.sourceId !== undefined && options.sourceId !== null) {
        assertValidUuid(options.sourceId, "source_id");
    }

    const findTracker = deps.findTrackerById ?? trackerRepository.findByIdForUser;
    const listSources =
        deps.listSyncableSources ?? trackerRepository.listSyncableSourcesForTracker;
    const findSource =
        deps.findSyncableSource ?? trackerRepository.findSyncableSourceForTracker;

    const tracker = await findTracker(userId, trackerId);
    if (!tracker) throw new HttpError(404, "Tracker not found.");
    if (!tracker.is_active) throw new HttpError(409, "Archived trackers cannot synchronize.");

    let sources;
    if (options.sourceId) {
        const source = await findSource(userId, trackerId, options.sourceId);
        if (!source) throw new HttpError(404, "Syncable source not found for this tracker.");
        sources = [source];
    } else {
        sources = await listSources(userId, trackerId, options.provider ?? null);
    }

    if (sources.length === 0) {
        throw new HttpError(
            400,
            options.provider === "take_u_forward"
                ? "This tracker has no connected Take U Forward profile."
                : "This tracker has no enabled syncable sources.",
        );
    }

    const results = [];
    for (const source of sources) {
        const result = await syncSingleSource(userId, tracker, source, deps);
        results.push(result);
    }

    const imported = results.reduce((sum, item) => sum + item.imported, 0);
    const updated = results.reduce((sum, item) => sum + item.updated, 0);
    const unchanged = results.reduce((sum, item) => sum + item.unchanged, 0);
    const syncedSources = results.filter((item) => item.status === "connected").length;
    const failedSources = results.length - syncedSources;

    if (syncedSources === 0 && failedSources > 0) {
        const firstFailure = results[0];
        throw new HttpError(
            firstFailure.statusCode ?? 502,
            firstFailure.error || "Unable to synchronize tracker activity.",
            { sources: results.map(({ statusCode: _code, ...rest }) => rest) },
        );
    }

    const cleanResults = results.map(({ statusCode: _code, ...rest }) => rest);
    const metrics = [...new Set(cleanResults.map((item) => item.metric).filter(Boolean))];

    return {
        imported,
        updated,
        unchanged,
        synced_sources: syncedSources,
        failed_sources: failedSources,
        ...(metrics.length === 1 ? { metric: metrics[0] } : {}),
        sources: cleanResults,
    };
}

module.exports = {
    syncTrackerSources,
    syncSingleSource,
    assertValidUuid,
};
