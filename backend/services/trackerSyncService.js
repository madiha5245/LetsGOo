const { syncTrackerSources } = require("./sync/syncService");

async function syncTufTracker(userId, trackerId) {
    return syncTrackerSources(userId, trackerId, { provider: "take_u_forward" });
}

module.exports = { syncTufTracker };
