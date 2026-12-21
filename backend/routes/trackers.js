const express = require("express");
const HttpError = require("../errors/httpError");
const {
    setDevelopmentUser,
} = require("../middleware/developmentUser");
const trackerService = require("../services/trackerService");
const { syncTufTracker } = require("../services/trackerSyncService");
const { syncTrackerSources } = require("../services/sync/syncService");

const router = express.Router();

router.use(setDevelopmentUser);

router.post("/", async (req, res) => {
    try {
        const tracker = await trackerService.createTracker(
            req.user.id,
            req.body,
        );

        res.status(201).json({
            status: "success",
            data: tracker,
        });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
                ...(error.details ? { details: error.details } : {}),
            });
        }

        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Tracker creation failed (${code}).`);
        return res.status(500).json({
            status: "error",
            message: "Unable to create tracker.",
        });
    }
});

router.get("/", async (req, res) => {
    try {
        const includeArchivedValue = req.query.includeArchived;
        if (
            includeArchivedValue !== undefined &&
            includeArchivedValue !== "true" &&
            includeArchivedValue !== "false"
        ) {
            throw new HttpError(
                400,
                "includeArchived must be true or false.",
            );
        }

        const trackers = await trackerService.listTrackers(
            req.user.id,
            includeArchivedValue === "true",
        );

        return res.status(200).json({
            status: "success",
            data: trackers,
        });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
                ...(error.details ? { details: error.details } : {}),
            });
        }

        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Tracker listing failed (${code}).`);
        return res.status(500).json({
            status: "error",
            message: "Unable to list trackers.",
        });
    }
});

router.post("/:id/sync", async (req, res) => {
    try {
        const result = await syncTrackerSources(req.user.id, req.params.id);
        return res.status(200).json({ status: "success", data: result });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
                ...(error.details ? { details: error.details } : {}),
            });
        }
        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Tracker synchronization failed (${code}).`);
        return res.status(500).json({ status: "error", message: "Unable to synchronize tracker." });
    }
});

router.post("/:id/sources/:sourceId/sync", async (req, res) => {
    try {
        const result = await syncTrackerSources(req.user.id, req.params.id, {
            sourceId: req.params.sourceId,
        });
        return res.status(200).json({ status: "success", data: result });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
                ...(error.details ? { details: error.details } : {}),
            });
        }
        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Tracker source synchronization failed (${code}).`);
        return res.status(500).json({ status: "error", message: "Unable to synchronize source." });
    }
});

router.post("/:id/sync-tuf", async (req, res) => {
    try {
        const result = await syncTufTracker(req.user.id, req.params.id);
        return res.status(200).json({ status: "success", data: result });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
                ...(error.details ? { details: error.details } : {}),
            });
        }
        console.error("Take U Forward synchronization failed.");
        return res.status(500).json({ status: "error", message: "Unable to synchronize tracker." });
    }
});

router.put("/:id", async (req, res) => {
    try {
        const tracker = await trackerService.updateTracker(
            req.user.id,
            req.params.id,
            req.body,
        );

        return res.status(200).json({
            status: "success",
            data: tracker,
        });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
                ...(error.details ? { details: error.details } : {}),
            });
        }

        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Tracker update failed (${code}).`);
        return res.status(500).json({
            status: "error",
            message: "Unable to update tracker.",
        });
    }
});

router.patch("/:id/archive", async (req, res) => {
    try {
        const tracker = await trackerService.setTrackerActive(
            req.user.id,
            req.params.id,
            false,
        );

        return res.status(200).json({
            status: "success",
            data: tracker,
        });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
                ...(error.details ? { details: error.details } : {}),
            });
        }

        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Tracker archive failed (${code}).`);
        return res.status(500).json({
            status: "error",
            message: "Unable to archive tracker.",
        });
    }
});

router.patch("/:id/restore", async (req, res) => {
    try {
        const tracker = await trackerService.setTrackerActive(
            req.user.id,
            req.params.id,
            true,
        );

        return res.status(200).json({
            status: "success",
            data: tracker,
        });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
                ...(error.details ? { details: error.details } : {}),
            });
        }

        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Tracker restore failed (${code}).`);
        return res.status(500).json({
            status: "error",
            message: "Unable to restore tracker.",
        });
    }
});

module.exports = router;
