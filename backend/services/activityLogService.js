const HttpError = require("../errors/httpError");
const activityLogRepository = require("../repositories/activityLogRepository");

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

function validateActivityInput(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new HttpError(400, "Request body must be a JSON object.");
    }

    if (
        typeof input.tracker_id !== "string" ||
        !UUID_PATTERN.test(input.tracker_id)
    ) {
        throw new HttpError(400, "tracker_id must be a valid UUID.");
    }

    const activityDate = validateDate(input.activity_date, "activity_date");

    if (
        input.occurred_at !== undefined &&
        input.occurred_at !== null &&
        (typeof input.occurred_at !== "string" ||
            Number.isNaN(Date.parse(input.occurred_at)))
    ) {
        throw new HttpError(400, "occurred_at must be a valid timestamp.");
    }

    if (
        Object.hasOwn(input, "entry_source") ||
        Object.hasOwn(input, "user_id")
    ) {
        throw new HttpError(
            400,
            "entry_source and user_id are set by the server.",
        );
    }

    return {
        tracker_id: input.tracker_id,
        activity_date: activityDate,
        occurred_at: input.occurred_at ?? null,
        completed: input.completed,
        quantity_value: input.quantity_value,
        duration_seconds: input.duration_seconds,
        notes:
            typeof input.notes === "string" && input.notes.trim()
                ? input.notes.trim()
                : null,
    };
}

function validateMeasurement(tracker, input) {
    if (tracker.tracking_type === "completion") {
        if (typeof input.completed !== "boolean") {
            throw new HttpError(
                400,
                "completed must be a boolean for completion trackers.",
            );
        }

        return {
            completed: input.completed,
            quantity_value: null,
            duration_seconds: null,
        };
    }

    if (tracker.tracking_type === "quantity") {
        const quantity = Number(input.quantity_value);
        if (
            input.quantity_value === "" ||
            input.quantity_value === null ||
            input.quantity_value === undefined ||
            !Number.isFinite(quantity) ||
            quantity <= 0
        ) {
            throw new HttpError(
                400,
                "quantity_value must be a positive number.",
            );
        }

        return {
            completed: null,
            quantity_value: quantity,
            duration_seconds: null,
        };
    }

    const duration = Number(input.duration_seconds);
    if (
        input.duration_seconds === "" ||
        input.duration_seconds === null ||
        input.duration_seconds === undefined ||
        !Number.isInteger(duration) ||
        duration <= 0
    ) {
        throw new HttpError(
            400,
            "duration_seconds must be a positive integer.",
        );
    }

    return {
        completed: null,
        quantity_value: null,
        duration_seconds: duration,
    };
}

async function createActivityLog(userId, input) {
    const validatedInput = validateActivityInput(input);
    const tracker = await activityLogRepository.findTrackerForUser(
        userId,
        validatedInput.tracker_id,
    );

    if (!tracker) {
        throw new HttpError(404, "Tracker not found.");
    }

    if (!tracker.is_active) {
        throw new HttpError(409, "Archived trackers cannot record activity.");
    }

    const measurement = validateMeasurement(tracker, validatedInput);

    return activityLogRepository.create(
        userId,
        validatedInput,
        measurement,
        "manual",
    );
}

async function listActivityLogs(userId, filters) {
    if (
        filters.tracker_id !== undefined &&
        (typeof filters.tracker_id !== "string" ||
            !UUID_PATTERN.test(filters.tracker_id))
    ) {
        throw new HttpError(400, "tracker_id must be a valid UUID.");
    }

    const startDate =
        filters.start_date === undefined
            ? null
            : validateDate(filters.start_date, "start_date");
    const endDate =
        filters.end_date === undefined
            ? null
            : validateDate(filters.end_date, "end_date");

    if (startDate && endDate && startDate > endDate) {
        throw new HttpError(
            400,
            "start_date must be on or before end_date.",
        );
    }

    return activityLogRepository.listByUser(userId, {
        tracker_id: filters.tracker_id ?? null,
        start_date: startDate,
        end_date: endDate,
    });
}

module.exports = {
    createActivityLog,
    listActivityLogs,
};
