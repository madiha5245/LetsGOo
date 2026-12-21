const express = require("express");
const HttpError = require("../errors/httpError");
const {
    setDevelopmentUser,
} = require("../middleware/developmentUser");
const activityLogService = require("../services/activityLogService");

const router = express.Router();

router.use(setDevelopmentUser);

router.post("/", async (req, res) => {
    try {
        const activity = await activityLogService.createActivityLog(
            req.user.id,
            req.body,
        );

        return res.status(201).json({
            status: "success",
            data: activity,
        });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
            });
        }

        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Activity log creation failed (${code}).`);
        return res.status(500).json({
            status: "error",
            message: "Unable to record activity.",
        });
    }
});

router.get("/", async (req, res) => {
    try {
        const activities = await activityLogService.listActivityLogs(
            req.user.id,
            req.query,
        );

        return res.status(200).json({
            status: "success",
            data: activities,
        });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
            });
        }

        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Activity log listing failed (${code}).`);
        return res.status(500).json({
            status: "error",
            message: "Unable to list activity.",
        });
    }
});

module.exports = router;
