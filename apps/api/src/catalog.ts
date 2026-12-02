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
  storyId: string | null;
  topic: { slug: string; name: string } | null;
  reportingOrigin: { id: string; name: string; syndicated: boolean } | null;
}

export interface StorySummary {
  id: string;
  headline: string;
  headlineSource: string;
  topic: ArticleItem["topic"];
  publicationCount: number;
  knownOriginCount: number;
  firstPublishedAt: string;
  lastPublishedAt: string;
  isFixture: boolean;
}

export interface StoryDetail extends StorySummary {
  articles: ArticleItem[];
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
  stories(limit: number): Promise<StorySummary[]>;
  story(id: string): Promise<StoryDetail | null>;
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
  story_id: string | null;
  topic_slug: string | null;
  topic_name: string | null;
  reporting_source_id: string | null;
  reporting_source_name: string | null;
}

const utcTimestamp = (column: string) =>
  `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

// Preserve PostgreSQL microseconds so the cursor can locate the exact last row.
const visibleArticles = `
  SELECT a.id, a.headline, a.description, a.original_url,
         ${utcTimestamp("a.published_at")} AS published_at,
         a.source_id, a.source_name, a.is_fixture, a.topic_slug, a.topic_name,
         a.reporting_source_id, a.reporting_source_name, m.story_id
  FROM newslens.eligible_articles a
  LEFT JOIN newslens.story_members m ON m.article_id = a.id AND m.processed_hash = a.content_hash
`;

// Prefer original coverage for the public title, then unknown provenance, then syndicated copies.
const representativeOrder = `
  CASE WHEN reporting_source_id = source_id THEN 0 WHEN reporting_source_id IS NULL THEN 1 ELSE 2 END,
  published_at, id
`;

export function createCatalog(pool: Pool): Catalog {
  return {
    async latest(limit, cursor) {
      const cursorClause = cursor ? "WHERE (a.published_at, a.id) < ($2::timestamptz, $3::uuid)" : "";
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
      const query = { text: `${visibleArticles} WHERE a.id = $1`, values: [id], query_timeout: 2_000 };
      const { rows } = await pool.query<ArticleRow>(query);
      return rows[0] ? toArticle(rows[0]) : null;
    },
    async stories(limit) {
      const query = {
        text: `
          WITH coverage AS (${visibleArticles}),
          representatives AS (
            SELECT DISTINCT ON (story_id) story_id, headline, source_name AS headline_source, topic_slug, topic_name
            FROM coverage WHERE story_id IS NOT NULL
            ORDER BY story_id, ${representativeOrder}
          ),
          stats AS (
            SELECT story_id, count(DISTINCT source_id)::int AS publications,
                   count(DISTINCT reporting_source_id)::int AS origins,
                   min(published_at) AS first_published, max(published_at) AS last_published,
                   bool_and(is_fixture) AS is_fixture
            FROM coverage WHERE story_id IS NOT NULL GROUP BY story_id
          )
          SELECT stats.*, representatives.headline, representatives.headline_source,
                 representatives.topic_slug, representatives.topic_name
          FROM stats JOIN representatives USING (story_id)
          JOIN newslens.stories s ON s.id = stats.story_id AND s.redirect_to IS NULL
          ORDER BY last_published DESC, story_id DESC LIMIT $1
        `,
        values: [limit],
        query_timeout: 2_000,
      };
      const { rows } = await pool.query<StoryRow>(query);
      return rows.map(toStory);
    },
    async story(id) {
      const query = {
        text: `
          WITH RECURSIVE redirects AS (
            SELECT id, redirect_to, ARRAY[id] AS visited FROM newslens.stories WHERE id = $1
            UNION ALL
            SELECT s.id, s.redirect_to, r.visited || s.id
            FROM redirects r JOIN newslens.stories s ON s.id = r.redirect_to
            WHERE NOT s.id = ANY(r.visited)
          ),
          coverage AS (
            ${visibleArticles}
            JOIN redirects r ON m.story_id = r.id AND r.redirect_to IS NULL
          )
          SELECT coverage.*, (row_number() OVER (ORDER BY ${representativeOrder}))::int AS representative_rank
          FROM coverage ORDER BY published_at, id
        `,
        values: [id],
        query_timeout: 2_000,
      };
      const { rows } = await pool.query<ArticleRow & { representative_rank: number }>(query);
      const representative = rows.find((row) => row.representative_rank === 1);
      if (!representative?.story_id) return null;
      return {
        id: representative.story_id,
        headline: representative.headline,
        headlineSource: representative.source_name,
        topic: toTopic(representative),
        publicationCount: new Set(rows.map((row) => row.source_id)).size,
        knownOriginCount: new Set(rows.flatMap((row) => row.reporting_source_id ?? [])).size,
        firstPublishedAt: rows[0].published_at,
        lastPublishedAt: rows[rows.length - 1].published_at,
        isFixture: rows.every((row) => row.is_fixture),
        articles: rows.map(toArticle),
      };
    },
  };
}

interface StoryRow {
  story_id: string;
  headline: string;
  headline_source: string;
  topic_slug: string | null;
  topic_name: string | null;
  publications: number;
  origins: number;
  first_published: string;
  last_published: string;
  is_fixture: boolean;
}

function toTopic(row: Pick<ArticleRow, "topic_slug" | "topic_name">): ArticleItem["topic"] {
  return row.topic_slug && row.topic_name ? { slug: row.topic_slug, name: row.topic_name } : null;
}

function toStory(row: StoryRow): StorySummary {
  return {
    id: row.story_id, headline: row.headline, headlineSource: row.headline_source, topic: toTopic(row),
    publicationCount: row.publications, knownOriginCount: row.origins,
    firstPublishedAt: row.first_published, lastPublishedAt: row.last_published, isFixture: row.is_fixture,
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
    storyId: row.story_id,
    topic: toTopic(row),
    reportingOrigin: row.reporting_source_id && row.reporting_source_name ? {
      id: row.reporting_source_id,
      name: row.reporting_source_name,
      syndicated: row.reporting_source_id !== row.source_id,
    } : null,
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
