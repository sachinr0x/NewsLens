import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { runMigrations } from "../scripts/migrate.ts";
import { checkDatabaseReadiness, createDatabasePool, getDatabaseUrl } from "../src/database.ts";

it("migrates a fresh database, serializes concurrent reruns, and detects history drift", async () => {
  const admin = createDatabasePool();
  // The identifier contains only a fixed prefix and generated hex characters.
  const name = `newslens_test_${randomUUID().replaceAll("-", "")}`;
  const testUrl = new URL(getDatabaseUrl());
  testUrl.pathname = `/${name}`;

  try {
    await admin.query(`CREATE DATABASE "${name}"`);
    const testPool = createDatabasePool(testUrl.toString());
    try {
      expect(await checkDatabaseReadiness(testPool)).toBe(false);

      const results = await Promise.allSettled([
        runMigrations(testPool),
        runMigrations(testPool),
      ]);
      const applied = results.flatMap((result) => {
        if (result.status === "rejected") {
          throw result.reason;
        }
        return result.value;
      });

      expect(applied).toEqual(["0001_catalog_schema.sql"]);
      expect(await checkDatabaseReadiness(testPool)).toBe(true);
      expect(await runMigrations(testPool)).toEqual([]);

      await testPool.query(
        "UPDATE public.schema_migrations SET checksum = $1 WHERE filename = $2",
        ["changed", "0001_catalog_schema.sql"],
      );
      await expect(runMigrations(testPool)).rejects.toThrow(
        "Migration history differs at 0001_catalog_schema.sql",
      );
    } finally {
      await testPool.end();
      await admin.query(`DROP DATABASE "${name}"`);
    }
  } finally {
    await admin.end();
  }
}, 20_000);
