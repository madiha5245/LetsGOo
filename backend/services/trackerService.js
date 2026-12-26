const HttpError = require("../errors/httpError");
const trackerRepository = require("../repositories/trackerRepository");
const { matchSourceUrl } = require("./sync/adapterRegistry");

const TRACKING_TYPES = new Set(["completion", "quantity", "duration"]);
const FREQUENCIES = new Set(["daily", "weekly", "custom"]);
const RECORDING_METHODS = new Set([
    "manual",
    "automatic",
    "notification",
]);
const UPDATE_FIELDS = new Set([
    "name",
    "description",
    "target_value",
    "tracking_type",
    "unit",
    "frequency",
    "scheduled_days",
    "recording_method",
    "reminder_time",
    "colour",
    "source_urls",
]);

function validateColour(colour) {
    if (colour === undefined || colour === null || colour === "") {
        return "#2563EB";
    }
    if (typeof colour !== "string" || !/^#[0-9a-fA-F]{6}$/.test(colour)) {
        throw new HttpError(400, "colour must be a six-digit hex colour.");
    }
    return colour.toUpperCase();
}

function validateSources(sourceUrls) {
    if (sourceUrls === undefined || sourceUrls === null) return [];
    if (!Array.isArray(sourceUrls)) {
        throw new HttpError(400, "source_urls must be an array.");
    }
    if (sourceUrls.length > 20) {
        throw new HttpError(400, "A tracker can have at most 20 source URLs.");
    }

    const sources = sourceUrls.map((value) => {
        if (typeof value !== "string" || !value.trim()) {
            throw new HttpError(400, "Each source URL must be a non-empty string.");
        }
        let url;
        try {
            url = new URL(value.trim());
        } catch {
            throw new HttpError(400, "Each source URL must be a valid HTTP or HTTPS URL.");
        }
        if (
            (url.protocol !== "http:" && url.protocol !== "https:") ||
            !url.hostname ||
            url.username ||
            url.password
        ) {
            throw new HttpError(400, "Each source URL must be a valid HTTP or HTTPS URL without credentials.");
        }
        url.hash = "";
        const normalizedUrl = url.toString();
        const matchedAdapter = matchSourceUrl(normalizedUrl);
        return {
            source_url: normalizedUrl,
            normalized_url: normalizedUrl,
            source_type: matchedAdapter?.source_type ?? "url",
            provider: matchedAdapter?.provider ?? null,
            provider_username: matchedAdapter?.provider_username ?? null,
            sync_status: matchedAdapter?.sync_status ?? "not_applicable",
        };
    });

    if (new Set(sources.map((source) => source.normalized_url)).size !== sources.length) {
        throw new HttpError(400, "Source URLs must be unique.");
    }
    return sources;
}

function validateReminderTime(reminderTime) {
    if (reminderTime === undefined || reminderTime === null || reminderTime === "") {
        return null;
    }

    if (
        typeof reminderTime !== "string" ||
        !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(reminderTime)
    ) {
        throw new HttpError(
            400,
            "reminder_time must be a valid 24-hour time in HH:mm or HH:mm:ss format.",
        );
    }

    return reminderTime;
}

function convertDurationTarget(targetValue, unit) {
    if (unit === "minutes") {
        return targetValue * 60;
    }

    if (unit === "hours") {
        return targetValue * 3600;
    }

    throw new HttpError(
        400,
        "Duration trackers must use minutes or hours.",
    );
}

function validateScheduledDays(scheduledDays, frequency) {
    if (frequency === "custom") {
        if (!Array.isArray(scheduledDays) || scheduledDays.length === 0) {
            throw new HttpError(
                400,
                "scheduled_days is required for custom frequency.",
            );
        }
    } else if (scheduledDays !== undefined && scheduledDays !== null) {
        throw new HttpError(
            400,
            "scheduled_days is only allowed for custom frequency.",
        );
    }

    if (scheduledDays === undefined || scheduledDays === null) {
        return null;
    }

    const isValid =
        Array.isArray(scheduledDays) &&
        scheduledDays.length > 0 &&
        scheduledDays.every(
            (day) =>
                Number.isInteger(day) &&
                day >= 1 &&
                day <= 7,
        ) &&
        new Set(scheduledDays).size === scheduledDays.length;

    if (!isValid) {
        throw new HttpError(
            400,
            "scheduled_days must contain unique weekdays from 1 to 7.",
        );
    }

    return scheduledDays;
}

function validateTrackerInput(input, targetValueInSeconds = false) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new HttpError(400, "Request body must be a JSON object.");
    }

    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name) {
        throw new HttpError(400, "name is required.");
    }

    if (!TRACKING_TYPES.has(input.tracking_type)) {
        throw new HttpError(
            400,
            "tracking_type must be completion, quantity, or duration.",
        );
    }

    if (!FREQUENCIES.has(input.frequency)) {
        throw new HttpError(
            400,
            "frequency must be daily, weekly, or custom.",
        );
    }

    const recordingMethod =
        input.recording_method === undefined
            ? "manual"
            : input.recording_method;

    if (!RECORDING_METHODS.has(recordingMethod)) {
        throw new HttpError(
            400,
            "recording_method must be manual, automatic, or notification.",
        );
    }

    const targetValue = Number(input.target_value);
    if (
        input.target_value === "" ||
        input.target_value === null ||
        input.target_value === undefined ||
        !Number.isFinite(targetValue) ||
        targetValue <= 0
    ) {
        throw new HttpError(400, "target_value must be a positive number.");
    }

    const unit =
        typeof input.unit === "string" && input.unit.trim()
            ? input.unit.trim()
            : null;

    if (
        (input.tracking_type === "quantity" ||
            input.tracking_type === "duration") &&
        !unit
    ) {
        throw new HttpError(
            400,
            `unit is required for ${input.tracking_type} trackers.`,
        );
    }

    if (input.tracking_type === "completion" && unit !== null) {
        throw new HttpError(
            400,
            "unit is not allowed for completion trackers.",
        );
    }

    if (
        input.tracking_type === "duration" &&
        unit !== "minutes" &&
        unit !== "hours"
    ) {
        throw new HttpError(
            400,
            "Duration trackers must use minutes or hours.",
        );
    }

    if (
        input.tracking_type === "completion" &&
        targetValue !== 1
    ) {
        throw new HttpError(
            400,
            "Completion trackers must use target_value 1.",
        );
    }

    const scheduledDays = validateScheduledDays(
        input.scheduled_days,
        input.frequency,
    );

    return {
        name,
        description:
            typeof input.description === "string" && input.description.trim()
                ? input.description.trim()
                : null,
        tracking_type: input.tracking_type,
        target_value:
            input.tracking_type === "duration"
                ? targetValueInSeconds
                    ? targetValue
                    : convertDurationTarget(targetValue, unit)
                : input.tracking_type === "completion"
                    ? 1
                    : targetValue,
        unit:
            input.tracking_type === "completion"
                ? null
                : unit,
        frequency: input.frequency,
        scheduled_days: scheduledDays,
        recording_method: recordingMethod,
        reminder_time: validateReminderTime(input.reminder_time),
        colour: validateColour(input.colour),
        sources: validateSources(input.source_urls),
    };
}

async function createTracker(userId, input) {
    const tracker = validateTrackerInput(input);
    return trackerRepository.create(userId, tracker);
}

async function listTrackers(userId, includeArchived) {
    return trackerRepository.listByUser(userId, includeArchived);
}

async function updateTracker(userId, trackerId, input) {
    const existingTracker = await trackerRepository.findByIdForUser(
        userId,
        trackerId,
    );

    if (!existingTracker) {
        throw new HttpError(404, "Tracker not found.");
    }

    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new HttpError(400, "Request body must be a JSON object.");
    }

    if (
        Object.hasOwn(input, "tracking_type") &&
        input.tracking_type !== existingTracker.tracking_type
    ) {
        throw new HttpError(
            400,
            "tracking_type cannot be changed after tracker creation.",
        );
    }

    if (Object.hasOwn(input, "user_id")) {
        throw new HttpError(
            400,
            "user_id cannot be changed.",
        );
    }

    const providedFields = Object.keys(input);
    if (providedFields.length === 0) {
        throw new HttpError(400, "At least one field must be provided.");
    }

    const unsupportedField = providedFields.find(
        (field) => !UPDATE_FIELDS.has(field),
    );
    if (unsupportedField) {
        throw new HttpError(
            400,
            `Unsupported update field: ${unsupportedField}.`,
        );
    }

    const mergedInput = {
        name: existingTracker.name,
        description: existingTracker.description,
        tracking_type: existingTracker.tracking_type,
        target_value: existingTracker.target_value,
        unit: existingTracker.unit,
        frequency: existingTracker.frequency,
        scheduled_days: existingTracker.scheduled_days,
        recording_method: existingTracker.recording_method,
        reminder_time: existingTracker.reminder_time,
        colour: existingTracker.colour,
        source_urls: existingTracker.sources.map((source) => source.source_url),
        ...input,
    };
    const validatedTracker = validateTrackerInput(
        mergedInput,
        existingTracker.tracking_type === "duration" &&
            !Object.hasOwn(input, "target_value"),
    );

    return trackerRepository.update(userId, trackerId, validatedTracker);
}

async function setTrackerActive(userId, trackerId, isActive) {
    const tracker = await trackerRepository.setActive(
        userId,
        trackerId,
        isActive,
    );

    if (!tracker) {
        throw new HttpError(404, "Tracker not found.");
    }

    return tracker;
}

module.exports = {
    createTracker,
    listTrackers,
    updateTracker,
    setTrackerActive,
};
