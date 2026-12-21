const express = require("express");
const HttpError = require("../errors/httpError");
const {
    setDevelopmentUser,
} = require("../middleware/developmentUser");
const calendarService = require("../services/calendarService");

const router = express.Router();

router.use(setDevelopmentUser);

router.get("/", async (req, res) => {
    try {
        const calendar = await calendarService.getCalendar(
            req.user.id,
            req.query,
        );

        return res.status(200).json({
            status: "success",
            data: calendar,
        });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({
                status: "error",
                message: error.message,
            });
        }

        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Calendar query failed (${code}).`);
        return res.status(500).json({
            status: "error",
            message: "Unable to load calendar.",
        });
    }
});

module.exports = router;
