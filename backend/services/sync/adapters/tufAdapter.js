const { getTufProfile, getTufHeatmap } = require("../../tufService");

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LOOKBACK_DAYS = 7;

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

function subtractDaysUtc(dateString, days) {
    const [year, month, day] = dateString.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() - days);
    return date.toISOString().slice(0, 10);
}

const tufAdapter = {
    provider: "take_u_forward",
    sourceType: "tuf_profile",
    supportedTrackingTypes: ["quantity"],
    metric: "submission_count",

    matchUrl(normalizedUrl) {
        const profile = getTufProfile(normalizedUrl);
        if (!profile) return null;
        return {
            provider: this.provider,
            source_type: this.sourceType,
            provider_username: profile.username,
            sync_status: "awaiting_sync",
        };
    },

    async fetchActivities(source, { cursor = null, signal } = {}) {
        const payload = await getTufHeatmap(source.provider_username, { signal });
        const rawContributions = payload?.data?.dailyContributions;
        if (!Array.isArray(rawContributions)) {
            throw new Error("Unexpected Take U Forward response format.");
        }

        const cutoffDate = isValidDateString(cursor)
            ? subtractDaysUtc(cursor, LOOKBACK_DAYS)
            : null;
        let nextCursor = isValidDateString(cursor) ? cursor : null;

        const recordsByKey = new Map();
        for (const day of rawContributions) {
            const count = Number(day?.count);
            if (!isValidDateString(day?.date) || !Number.isFinite(count) || count <= 0) {
                continue;
            }
            if (!nextCursor || day.date > nextCursor) {
                nextCursor = day.date;
            }
            if (cutoffDate && day.date < cutoffDate) {
                continue;
            }

            const externalActivityKey = `${source.id}:${day.date}`;
            recordsByKey.set(externalActivityKey, {
                externalActivityKey,
                externalMetric: this.metric,
                activityDate: day.date,
                occurredAt: null,
                completed: null,
                quantityValue: count,
                durationSeconds: null,
                notes: `Take U Forward submissions for ${source.provider_username}.`,
            });
        }

        return {
            records: [...recordsByKey.values()],
            nextCursor,
        };
    },
};

module.exports = tufAdapter;
