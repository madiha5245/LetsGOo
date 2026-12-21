const HttpError = require("../errors/httpError");
const calendarRepository = require("../repositories/calendarRepository");

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateDate(value, fieldName) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        throw new HttpError(400, `${fieldName} must be a valid YYYY-MM-DD date.`);
    }

    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        throw new HttpError(400, `${fieldName} must be a valid YYYY-MM-DD date.`);
    }

    return value;
}

function getDurationDivisor(unit) {
    if (unit === "hours") {
        return 3600;
    }

    return 60;
}

function getProgress(tracker, activity) {
    if (tracker.tracking_type === "completion") {
        const completed = activity?.completed === true;
        return {
            actualValue: completed ? 1 : 0,
            targetValue: 1,
            hasProgress: completed,
            met: completed,
        };
    }

    if (tracker.tracking_type === "quantity") {
        const actualValue = Number(activity?.quantity_value ?? 0);
        const targetValue = Number(tracker.target_value);
        return {
            actualValue,
            targetValue,
            hasProgress: actualValue > 0,
            met: actualValue >= targetValue,
        };
    }

    const divisor = getDurationDivisor(tracker.unit);
    const actualSeconds = Number(activity?.duration_seconds ?? 0);
    const targetSeconds = Number(tracker.target_value);
    return {
        actualValue: actualSeconds / divisor,
        targetValue: targetSeconds / divisor,
        targetValueSeconds: targetSeconds,
        hasProgress: actualSeconds > 0,
        met: actualSeconds >= targetSeconds,
    };
}

function buildDayDetails(scheduledTrackers, activitiesByTracker) {
    return scheduledTrackers.map((tracker) => {
        const activity = activitiesByTracker.get(tracker.id);
        const progress = getProgress(tracker, activity);

        return {
            tracker_id: tracker.id,
            tracker_name: tracker.name,
            tracking_type: tracker.tracking_type,
            unit: tracker.unit,
            actual_value: progress.actualValue,
            target_value: progress.targetValue,
            ...(progress.targetValueSeconds !== undefined
                ? { target_value_seconds: progress.targetValueSeconds }
                : {}),
            status: progress.met
                ? "complete"
                : progress.hasProgress
                    ? "in_progress"
                    : "not_started",
            is_active: tracker.is_active,
        };
    });
}

function buildHistoricalDetails(activitiesByTracker, scheduledIds) {
    return [...activitiesByTracker.values()]
        .filter(
            (activity) =>
                !scheduledIds.has(activity.tracker_id),
        )
        .map((activity) => {
            const progress = getProgress(activity, activity);
            return {
                tracker_id: activity.tracker_id,
                tracker_name: activity.name,
                tracking_type: activity.tracking_type,
                unit: activity.unit,
                actual_value: progress.actualValue,
                target_value: progress.targetValue,
                ...(progress.targetValueSeconds !== undefined
                    ? { target_value_seconds: progress.targetValueSeconds }
                    : {}),
                status: "historical",
                is_active: activity.is_active,
            };
        });
}

async function getCalendar(userId, query) {
    if (!query.start_date || !query.end_date) {
        throw new HttpError(
            400,
            "start_date and end_date are required.",
        );
    }

    const startDate = validateDate(query.start_date, "start_date");
    const endDate = validateDate(query.end_date, "end_date");
    if (startDate > endDate) {
        throw new HttpError(
            400,
            "start_date must be on or before end_date.",
        );
    }

    const start = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);
    const dayCount = Math.floor((end - start) / 86400000) + 1;
    if (dayCount > 366) {
        throw new HttpError(
            400,
            "Calendar ranges cannot exceed 366 days.",
        );
    }

    if (
        query.tracker_id !== undefined &&
        (typeof query.tracker_id !== "string" ||
            !UUID_PATTERN.test(query.tracker_id))
    ) {
        throw new HttpError(400, "tracker_id must be a valid UUID.");
    }

    const trackerId = query.tracker_id ?? null;
    const [scheduledRows, activityRows] = await Promise.all([
        calendarRepository.listScheduledTrackers(
            userId,
            startDate,
            endDate,
            trackerId,
        ),
        calendarRepository.listActivityForRange(
            userId,
            startDate,
            endDate,
            trackerId,
        ),
    ]);

    const scheduledByDate = new Map();
    for (const row of scheduledRows) {
        const date = row.activity_date;
        const trackers = scheduledByDate.get(date) ?? [];
        trackers.push(row);
        scheduledByDate.set(date, trackers);
    }

    const activitiesByDate = new Map();
    for (const row of activityRows) {
        const date = row.activity_date;
        const activities = activitiesByDate.get(date) ?? new Map();
        activities.set(row.tracker_id, row);
        activitiesByDate.set(date, activities);
    }

    const days = [];
    for (let index = 0; index < dayCount; index += 1) {
        const date = new Date(start);
        date.setUTCDate(start.getUTCDate() + index);
        const dateKey = date.toISOString().slice(0, 10);
        const scheduledTrackers = scheduledByDate.get(dateKey) ?? [];
        const activities = activitiesByDate.get(dateKey) ?? new Map();
        const details = buildDayDetails(scheduledTrackers, activities);
        const scheduledIds = new Set(
            scheduledTrackers.map((tracker) => tracker.id),
        );
        const historicalDetails = buildHistoricalDetails(
            activities,
            scheduledIds,
        );

        let status = "grey";
        if (details.length > 0) {
            const allMet = details.every((detail) => detail.status === "complete");
            const anyProgress = details.some(
                (detail) => detail.status !== "not_started",
            );
            status = allMet
                ? "dark_green"
                : anyProgress
                    ? "light_green"
                    : "grey";
        }

        days.push({
            date: dateKey,
            status,
            details,
            historical_details: historicalDetails,
        });
    }

    return {
        start_date: startDate,
        end_date: endDate,
        days,
    };
}

module.exports = {
    getCalendar,
};
