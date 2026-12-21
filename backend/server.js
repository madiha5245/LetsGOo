
const express = require("express");
const cors = require("cors");
const path = require("node:path");

require("dotenv").config({
    path: path.resolve(__dirname, "../.env.local")
});

const { checkDatabaseConnection } = require("./db");
const trackerRoutes = require("./routes/trackers");
const activityLogRoutes = require("./routes/activityLogs");
const calendarRoutes = require("./routes/calendar");
const { getTufHeatmap } = require("./services/tufService");

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use("/api/trackers", trackerRoutes);
app.use("/api/activity-logs", activityLogRoutes);
app.use("/api/calendar", calendarRoutes);

// First API endpoint
app.get("/", (req, res) => {
    res.json({
        status: "success",
        message: "Welcome to LetsGOo backend!"
    });
});

app.get("/tuf", async (req, res) => {
    try {
        const username = req.query.username || "beginner25";
        const result = await getTufHeatmap(username);
        res.json({
            status: "success",
            message: "This is the API endpoint of LetsGOo backend!",
            data: result,
        });
    } catch (error) {
        res.status(502).json({ status: "error", message: "Unable to load Take U Forward statistics." });
    }
});
app.get("/api/health", (req, res) => {
    res.json({
        status: "success",
        message: "LetsGOo backend is running!"
    });
});

app.get("/api/db-health", async (req, res) => {
    try {
        await checkDatabaseConnection();
        res.json({
            status: "success",
            database: "connected"
        });
    } catch (error) {
        const code = typeof error.code === "string" ? error.code : "unknown";
        console.error(`Neon database connectivity check failed (${code}).`);
        res.status(503).json({
            status: "error",
            message: "Database connection unavailable"
        });
    }
});

// Start server
const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
