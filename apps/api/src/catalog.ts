import type { Pool } from "pg";

export const articleIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ArticleItem {
  id: string;
  headline: string;
  description: string | null;
  publishedAt: string;
  source: { id: string; name: string };
  originalUrl: string;
  isFixture: boolean;
}

export interface LatestPage {
  items: ArticleItem[];
  nextCursor: string | null;
}

export interface FeedCursor {
  publishedAt: string;
  id: string;
}

export interface Catalog {
  latest(limit: number, cursor: FeedCursor | null): Promise<LatestPage>;
  article(id: string): Promise<ArticleItem | null>;
}

interface ArticleRow {
  id: string;
  headline: string;
  description: string | null;
  published_at: string;
  source_id: string;
  source_name: string;
  original_url: string;
  is_fixture: boolean;
}

// Preserve PostgreSQL microseconds so the cursor can locate the exact last row.
const visibleArticles = `
  SELECT a.id, a.headline, a.description, a.original_url,
         to_char(a.published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS published_at,
         s.id AS source_id, s.name AS source_name, i.kind = 'fixture' AS is_fixture
  FROM newslens.articles a
  JOIN newslens.source_integrations i ON i.id = a.integration_id
  JOIN newslens.sources s ON s.id = i.source_id
  WHERE a.visible AND i.enabled AND i.storage_allowed AND i.display_allowed
    AND a.rights_version = i.rights_version
    AND (a.expires_at IS NULL OR a.expires_at > now())
`;

export function createCatalog(pool: Pool): Catalog {
  return {
    async latest(limit, cursor) {
      const cursorClause = cursor ? "AND (a.published_at, a.id) < ($2::timestamptz, $3::uuid)" : "";
      const values = cursor ? [limit + 1, cursor.publishedAt, cursor.id] : [limit + 1];
      const query = {
        text: `${visibleArticles} ${cursorClause} ORDER BY a.published_at DESC, a.id DESC LIMIT $1`,
        values,
        query_timeout: 2_000,
      };
      const { rows } = await pool.query<ArticleRow>(query);
      const items = rows.slice(0, limit).map(toArticle);
      const last = items.at(-1);
      return {
        items,
        nextCursor: last && rows.length > limit ? encodeCursor(last) : null,
      };
    },
    async article(id) {
      const query = { text: `${visibleArticles} AND a.id = $1`, values: [id], query_timeout: 2_000 };
      const { rows } = await pool.query<ArticleRow>(query);
      return rows[0] ? toArticle(rows[0]) : null;
    },
  };
}

function toArticle(row: ArticleRow): ArticleItem {
  return {
    id: row.id,
    headline: row.headline,
    description: row.description,
    publishedAt: row.published_at,
    source: { id: row.source_id, name: row.source_name },
    originalUrl: row.is_fixture ? `/demo/articles/${row.id}` : row.original_url,
    isFixture: row.is_fixture,
  };
}

function encodeCursor({ publishedAt, id }: FeedCursor): string {
  return Buffer.from(`${publishedAt},${id}`).toString("base64url");
}

export function parseLatestQuery(limitInput: unknown, cursorInput: unknown): {
  limit: number;
  cursor: FeedCursor | null;
} | null {
  if (limitInput !== undefined && (
    typeof limitInput !== "string" || !/^(?:[1-9]|[1-4][0-9]|50)$/.test(limitInput)
  )) {
    return null;
  }

  const limit = limitInput === undefined ? 20 : Number(limitInput);
  if (cursorInput === undefined) {
    return { limit, cursor: null };
  }
  if (typeof cursorInput !== "string" || !/^[\w-]{86}$/.test(cursorInput)) {
    return null;
  }

  const [publishedAt, id, extra] = Buffer.from(cursorInput, "base64url").toString("utf8").split(",");
  if (extra !== undefined || !articleIdPattern.test(id) ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(publishedAt)) {
    return null;
  }

  const parsed = new Date(publishedAt);
  const cursor = { publishedAt, id };
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 23) !== publishedAt.slice(0, 23)
      || encodeCursor(cursor) !== cursorInput) {
    return null;
  }
  return { limit, cursor };
}
