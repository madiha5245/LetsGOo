const { Pool } = require("pg");

const rawConnectionString = process.env.DATABASE_URL;

if (!rawConnectionString) {
    throw new Error(
        "Missing DATABASE_URL. Load the project root .env.local or configure DATABASE_URL in the backend environment."
    );
}

let connectionUrl;

try {
    connectionUrl = new URL(rawConnectionString);
} catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.");
}

if (connectionUrl.protocol !== "postgres:" && connectionUrl.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must use the postgres or postgresql protocol.");
}

if (connectionUrl.searchParams.get("sslmode") === "require") {
    connectionUrl.searchParams.set("sslmode", "verify-full");
}

const pool = new Pool({
    connectionString: connectionUrl.toString(),
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000
});

pool.on("error", (error) => {
    const code = typeof error.code === "string" ? error.code : "unknown";
    console.error(`Unexpected PostgreSQL pool error (${code}).`);
});

async function checkDatabaseConnection() {
    const result = await pool.query("SELECT 1 AS connected");
    return result.rows[0].connected === 1;
}

module.exports = {
    pool,
    checkDatabaseConnection
};
