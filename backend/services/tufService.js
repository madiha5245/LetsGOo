const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;

function getTufProfile(urlValue) {
    let url;
    try {
        url = new URL(urlValue);
    } catch {
        return null;
    }
    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "takeuforward.org") {
        return null;
    }
    const match = url.pathname.match(/^\/profile\/([a-zA-Z0-9_-]+)\/?$/);
    if (!match || !USERNAME_PATTERN.test(match[1])) return null;
    return { username: match[1] };
}

const DEFAULT_TIMEOUT_MS = 10000;

async function getTufHeatmap(username, options = {}) {
    if (!USERNAME_PATTERN.test(username)) {
        throw new Error("Invalid Take U Forward username.");
    }
    const signal = options.signal ?? AbortSignal.timeout(DEFAULT_TIMEOUT_MS);
    const response = await fetch(
        `https://tuf-stats.tashif.codes/${encodeURIComponent(username)}/heatmap`,
        { signal },
    );
    if (!response.ok) {
        throw new Error("Unable to load Take U Forward statistics.");
    }
    return response.json();
}

module.exports = { getTufProfile, getTufHeatmap };
