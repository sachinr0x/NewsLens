import pg from "pg";
import type { Pool } from "pg";

export function getDatabaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required");
  }
  return url;
}

export function createDatabasePool(connectionString = getDatabaseUrl()) {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 2_000 });
  pool.on("error", () => console.error("PostgreSQL idle connection failed"));
  return pool;
}

export async function checkDatabaseReadiness(pool: Pool) {
  const query = {
    text: "SELECT to_regclass('newslens.eligible_articles') IS NOT NULL AS ready",
    query_timeout: 2_000,
  };
  const { rows } = await pool.query<{ ready: boolean }>(query);
  return rows[0]?.ready === true;
}
