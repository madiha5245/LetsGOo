
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// First API endpoint
app.get("/", (req, res) => {
    res.json({
        status: "success",
        message: "Welcome to LetsGOo backend!"
    });
});

app.get("/tuf", async (req, res) => {
    const username = req.query.username || "beginner25";
    const url = `https://tuf-stats.tashif.codes/${username}/heatmap`;
    const response = await fetch(url);
    const result = await response.json();
    res.json({
        status: "success",
        message: "This is the API endpoint of LetsGOo backend!",
        data: result
    });
});
app.get("/api/health", (req, res) => {
    res.json({
        status: "success",
        message: "LetsGOo backend is running!"
    });
});

// Start server
const PORT = 5000;

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
