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

async function getTufHeatmap(username) {
    if (!USERNAME_PATTERN.test(username)) {
        throw new Error("Invalid Take U Forward username.");
    }
    const response = await fetch(`https://tuf-stats.tashif.codes/${encodeURIComponent(username)}/heatmap`);
    if (!response.ok) {
        throw new Error("Unable to load Take U Forward statistics.");
    }
    return response.json();
}

module.exports = { getTufProfile, getTufHeatmap };
