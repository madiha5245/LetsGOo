const tufAdapter = require("./adapters/tufAdapter");

const ADAPTERS = [tufAdapter];
const ADAPTERS_BY_PROVIDER = new Map(
    ADAPTERS.map((adapter) => [adapter.provider, adapter]),
);

function getAdapter(provider) {
    return ADAPTERS_BY_PROVIDER.get(provider) ?? null;
}

function matchSourceUrl(normalizedUrl) {
    for (const adapter of ADAPTERS) {
        const match = adapter.matchUrl(normalizedUrl);
        if (match) return match;
    }
    return null;
}

function listSupportedProviders() {
    return ADAPTERS.map((adapter) => adapter.provider);
}

module.exports = {
    getAdapter,
    matchSourceUrl,
    listSupportedProviders,
};
