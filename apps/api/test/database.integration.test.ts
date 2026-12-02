import { randomUUID } from "node:crypto";
import request from "supertest";
import { expect, it } from "vitest";
import { runMigrations } from "../scripts/migrate.ts";
import { createApp } from "../src/app.ts";
import { createCatalog } from "../src/catalog.ts";
import { checkDatabaseReadiness, createDatabasePool, getDatabaseUrl } from "../src/database.ts";

it("migrates concurrently and exposes a paginated, rights-aware catalog", async () => {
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

      expect(applied).toEqual(["0001_catalog_schema.sql", "0002_article_catalog.sql", "0003_story_catalog.sql"]);
      expect(await checkDatabaseReadiness(testPool)).toBe(true);
      expect(await runMigrations(testPool)).toEqual([]);

      const catalog = createCatalog(testPool);
      const api = request(createApp(() => checkDatabaseReadiness(testPool), catalog));
      await api.get("/api/v1/feed/latest").expect(200, { items: [], nextCursor: null });

      await testPool.query(`
        INSERT INTO newslens.sources (slug, name, website_url)
        VALUES ('test-journal', 'Test Journal', 'https://test-journal.example.invalid');
        INSERT INTO newslens.source_integrations
          (source_id, kind, enabled, storage_allowed, display_allowed, rights_version)
        SELECT id, 'fixture', true, true, true, 'fixture-v1' FROM newslens.sources;
        INSERT INTO newslens.articles (
          integration_id, provider_article_id, original_url, canonical_url, headline,
          published_at, visible, content_hash, rights_version, expires_at
        )
        SELECT integration.id, rows.key, '/original/' || rows.key, '/canonical/' || rows.key,
               rows.headline, rows.published_at::timestamptz, rows.visible, 'hash', rows.rights,
               rows.expires::timestamptz
        FROM newslens.source_integrations integration
        CROSS JOIN (VALUES
          ('newest', 'Newest', '2026-11-27T15:00:01.123457Z', true, 'fixture-v1', NULL),
          ('next', 'Next', '2026-11-27T15:00:01.123456Z', true, 'fixture-v1', NULL),
          ('tied', 'Tied', '2026-11-27T15:00:01.123456Z', true, 'fixture-v1', NULL),
          ('suppressed', 'Suppressed', '2026-11-27T16:00:00Z', false, 'fixture-v1', NULL),
          ('stale-rights', 'Stale rights', '2026-11-27T16:00:00Z', true, 'prior', NULL),
          ('expired', 'Expired', '2026-11-27T16:00:00Z', true, 'fixture-v1', '2000-01-01T00:00:00Z')
        ) AS rows(key, headline, published_at, visible, rights, expires)
      `);

      const first = await api.get("/api/v1/feed/latest?limit=1").expect(200);
      expect(first.body.items.map((item: { headline: string }) => item.headline)).toEqual(["Newest"]);
      const firstArticle = first.body.items[0];
      expect(firstArticle).toMatchObject({
        source: { name: "Test Journal" },
        publishedAt: "2026-11-27T15:00:01.123457Z",
        originalUrl: `/demo/articles/${firstArticle.id}`,
        isFixture: true,
      });
      const second = await api.get("/api/v1/feed/latest")
        .query({ limit: 1, cursor: first.body.nextCursor }).expect(200);
      const last = await api.get("/api/v1/feed/latest")
        .query({ limit: 1, cursor: second.body.nextCursor }).expect(200);
      expect(new Set([second.body.items[0].headline, last.body.items[0].headline]))
        .toEqual(new Set(["Next", "Tied"]));
      expect(last.body.nextCursor).toBeNull();
      await api.get(`/api/v1/articles/${firstArticle.id}`).expect(200, firstArticle);
      await api.get("/api/v1/feed/latest?limit=51&cursor=invalid").expect(400);
      await api.get("/api/v1/feed/latest?limit=2&cursor=invalid").expect(400);

      const storyId = (await testPool.query<{ id: string }>(
        "INSERT INTO newslens.stories DEFAULT VALUES RETURNING id",
      )).rows[0].id;
      await testPool.query(`
        UPDATE newslens.articles a SET reporting_source_id = i.source_id, topic_slug = 'civic-life'
        FROM newslens.source_integrations i WHERE a.integration_id = i.id;
        INSERT INTO newslens.sources (slug, name, website_url)
        VALUES ('copy-journal', 'Copy Journal', 'https://copy-journal.example.invalid');
        INSERT INTO newslens.source_integrations
          (source_id, kind, enabled, storage_allowed, display_allowed, rights_version)
        SELECT id, 'fixture', true, true, true, 'fixture-v1' FROM newslens.sources WHERE slug = 'copy-journal';
        INSERT INTO newslens.articles (
          integration_id, provider_article_id, original_url, canonical_url, headline,
          published_at, content_hash, rights_version, reporting_source_id
        )
        SELECT i.id, 'syndicated', '/original/copy', '/canonical/copy', 'Syndicated',
               '2026-11-27T16:00:00Z', 'hash', 'fixture-v1', origin.id
        FROM newslens.source_integrations i JOIN newslens.sources s ON s.id = i.source_id
        CROSS JOIN newslens.sources origin WHERE s.slug = 'copy-journal' AND origin.slug = 'test-journal';
      `);
      await testPool.query(`
        INSERT INTO newslens.story_members (article_id, story_id, processed_hash, algorithm_version)
        SELECT id, $1, content_hash, 'test' FROM newslens.articles
        WHERE provider_article_id IN ('newest', 'syndicated', 'suppressed', 'stale-rights', 'expired')
      `, [storyId]);
      const alias = (await testPool.query<{ id: string }>(
        "INSERT INTO newslens.stories (redirect_to) VALUES ($1) RETURNING id", [storyId],
      )).rows[0].id;
      const list = await api.get("/api/v1/stories").expect(200);
      expect(list.body.items).toMatchObject([{
        id: storyId, headline: "Newest", publicationCount: 2, knownOriginCount: 1, topic: { slug: "civic-life" },
      }]);
      const detail = await api.get(`/api/v1/stories/${alias}`).expect(200);
      expect(detail.body).toMatchObject({
        ...list.body.items[0],
        articles: [
          { headline: "Newest", reportingOrigin: { name: "Test Journal", syndicated: false } },
          { headline: "Syndicated", reportingOrigin: { name: "Test Journal", syndicated: true } },
        ],
      });
      await testPool.query("UPDATE newslens.articles SET content_hash = 'updated' WHERE provider_article_id = 'newest'");
      const revised = await api.get(`/api/v1/stories/${storyId}`).expect(200);
      expect(revised.body).toMatchObject({ headline: "Syndicated", publicationCount: 1 });

      await testPool.query("UPDATE newslens.source_integrations SET enabled = false");
      await api.get("/api/v1/feed/latest").expect(200, { items: [], nextCursor: null });
      await api.get(`/api/v1/articles/${firstArticle.id}`).expect(404);
      await api.get(`/api/v1/stories/${storyId}`).expect(404);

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
