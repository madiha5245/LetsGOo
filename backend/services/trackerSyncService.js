const HttpError = require("../errors/httpError");
const trackerRepository = require("../repositories/trackerRepository");
const activityLogRepository = require("../repositories/activityLogRepository");
const { getTufHeatmap } = require("./tufService");

async function syncTufTracker(userId, trackerId) {
    const tracker = await trackerRepository.findByIdForUser(userId, trackerId);
    if (!tracker) throw new HttpError(404, "Tracker not found.");
    if (!tracker.is_active) throw new HttpError(409, "Archived trackers cannot synchronize.");
    if (tracker.tracking_type !== "quantity") {
        throw new HttpError(400, "Take U Forward submission imports require a quantity tracker.");
    }

    const sources = await trackerRepository.listTufSourcesForTracker(userId, trackerId);
    if (sources.length === 0) {
        throw new HttpError(400, "This tracker has no connected Take U Forward profile.");
    }

    let imported = 0;
    for (const source of sources) {
        try {
            const payload = await getTufHeatmap(source.provider_username);
            const contributions = Array.isArray(payload?.data?.dailyContributions)
                ? payload.data.dailyContributions
                    .filter((day) => typeof day?.date === "string" && Number.isFinite(Number(day?.count)) && Number(day.count) > 0)
                    .map((day) => ({ date: day.date, count: Number(day.count) }))
                : [];
            const rows = await activityLogRepository.importTufSubmissionDays(
                userId,
                trackerId,
                source.id,
                source.provider_username,
                contributions,
            );
            imported += rows.length;
            await trackerRepository.markSourceSynced(userId, source.id, "connected");
        } catch (error) {
            await trackerRepository.markSourceSynced(userId, source.id, "error");
            if (error instanceof HttpError) throw error;
            throw new HttpError(502, "Unable to synchronize Take U Forward activity.");
        }
    }
    return { imported, metric: "submission_count" };
}

module.exports = { syncTufTracker };
