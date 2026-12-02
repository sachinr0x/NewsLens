# Foundation architecture

## Scope and data flow

React reads the Latest feed and story coverage through a same-origin JSON API. In development, Vite proxies API requests to Express. Python imports fixtures and processes topic and story assignments in PostgreSQL. Express reads the shared eligible catalog and serves liveness and readiness probes.

```mermaid
flowchart LR
    Reader[Browser] --> API[Express JSON API]
    API -->|Reads catalog and owns account writes| DB[(PostgreSQL)]
    Sources[Approved sources and fixtures] --> Worker[Python ingestion and NLP]
    Worker -->|Owns catalog and processing writes| DB
    Worker -->|Eligible excerpts only| Model[Optional summary provider]
    Migrate[SQL migration command] --> DB
```

The browser, Python fixture import, catalog, and API probes are implemented. Scheduled processing and model integration come later. Python and Express communicate through durable PostgreSQL rows. Deployment will use separate restricted database roles for migrations, the API, and the worker. Local development currently shares the Compose database account.

## Schema

| Current object | Ownership and purpose |
|---|---|
| `public.schema_migrations` | Migration runner. Filename primary key, SHA-256 checksum, and application timestamp. |
| `newslens.sources` | Fictional publisher registry. Unique stable slug, display name, and reserved demo origin. |
| `newslens.source_integrations` | Integration per publisher and kind, with independent switches for enabled, storage allowed, display allowed, and a rights version. |
| `newslens.articles` | Stable UUID, provider key, canonical and original URL, permitted metadata, UTC timestamps, fingerprint, rights version, visibility, and expiry. |
| `newslens.eligible_articles` | Shared read view enforcing storage, display, visibility, current rights, and expiry. Both Express and the clustering CLI use it. |
| `newslens.topics`, `newslens.stories` | Topic vocabulary and stable story IDs, including aliases for merged stories. |
| `newslens.story_members`, `newslens.story_corrections` | One membership per article revision and an audit trail for operator moves, splits, and merges. |

The importer normalizes URLs conservatively and compares the provider-scoped ID and canonical URL. The database enforces uniqueness on both keys. A changed headline or permitted description updates the same article ID. Fixture reruns preserve existing registry permissions and article moderation state. The guest API checks integration status, display and storage permissions, matching rights versions, suppression, and expiry on every read. A partial index on `(published_at DESC, id DESC)` supports the keyset query.

The later schema will add article revision history, summary and embedding metadata, jobs, source ratings, and private account tables. Public story titles, timestamps, and counts are derived from eligible members at read time. Assignments carry the input content hash so a changed headline is excluded from its old group until reprocessed.

## Operations

The migration command takes a database-scoped transaction lock, verifies existing filenames and checksums, and applies pending files in lexical order. Treat applied migrations as immutable and append a new numbered file for a change. The fixture importer has a separate transaction lock and reports inserted, updated, unchanged, and rejected records. It imports the local corpus in one transaction. Operational database errors roll back the attempt.

See the [foundation decision record](decisions/0001-foundation.md), [clustering design and evaluation](story-clustering.md), and [OpenAPI contract](api/openapi.yaml).
