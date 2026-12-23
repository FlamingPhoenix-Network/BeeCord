const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

const databaseConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : process.env.PGHOST
    ? {
        host: process.env.PGHOST,
        port: Number(process.env.PGPORT || 5432),
        user: process.env.PGUSER,
        password: process.env.PGPASSWORD,
        database: process.env.PGDATABASE,
      }
    : null;

if (!databaseConfig) throw new Error("DATABASE_URL or PGHOST must be configured");

const pool = new Pool({
  ...databaseConfig,
  max: Number(process.env.DB_POOL_SIZE || 10),
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

async function migrate() {
  const migrationDirectory = path.join(__dirname, "migrations");
  const migrations = fs.readdirSync(migrationDirectory)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(711204881)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    for (const name of migrations) {
      const existing = await client.query(
        "SELECT 1 FROM schema_migrations WHERE name = $1",
        [name]
      );
      if (existing.rowCount) continue;

      await client.query("BEGIN");
      await client.query(fs.readFileSync(path.join(migrationDirectory, name), "utf8"));
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw new Error("Database migration failed", { cause: error });
  } finally {
    await client.query("SELECT pg_advisory_unlock(711204881)").catch(() => {});
    client.release();
  }
}

module.exports = { pool, migrate };
