import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import type { Pool } from "pg";
import { createDatabasePool } from "../src/database.ts";

const migrationsDirectory = new URL("../../../database/migrations/", import.meta.url);

export async function runMigrations(pool: Pool) {
  const filenames = (await readdir(migrationsDirectory))
    .filter((filename) => /^\d{4}_[a-z0-9_]+\.sql$/.test(filename))
    .sort();
  const migrations = await Promise.all(filenames.map(async (filename) => {
    const sql = await readFile(new URL(filename, migrationsDirectory), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    return { filename, sql, checksum };
  }));

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize runners before the first migration table exists.
    await client.query("SELECT pg_advisory_xact_lock(114653471, 1)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        filename text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const { rows } = await client.query<{ filename: string; checksum: string }>(
      'SELECT filename, checksum FROM public.schema_migrations ORDER BY filename COLLATE "C"',
    );

    // A checkout may only append migrations to the history already in this database.
    for (const [index, { filename, checksum }] of rows.entries()) {
      const expected = migrations[index];
      if (expected?.filename !== filename || expected.checksum !== checksum) {
        throw new Error(`Migration history differs at ${filename}`);
      }
    }

    const pending = migrations.slice(rows.length);
    for (const { filename, sql, checksum } of pending) {
      await client.query(sql);
      await client.query(
        "INSERT INTO public.schema_migrations (filename, checksum) VALUES ($1, $2)",
        [filename, checksum],
      );
    }
    await client.query("COMMIT");

    return pending.map(({ filename }) => filename);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

if (import.meta.main) {
  const pool = createDatabasePool();
  try {
    const applied = await runMigrations(pool);
    console.log(applied.length ? `Applied ${applied.join(", ")}` : "Database is up to date");
  } finally {
    await pool.end();
  }
}
