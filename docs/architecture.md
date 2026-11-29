# Foundation architecture

## Scope and data flow

The React Latest feed reads a same-origin JSON API. In development, Vite proxies API requests to Express. The local Python fixture importer writes eligible catalog records to PostgreSQL. Express serves catalog and article reads and two operational probes. Readiness checks for the catalog with bounded connection and query timeouts. Liveness checks the HTTP process independently of PostgreSQL.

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

The importer normalizes URLs conservatively and compares the provider-scoped ID and canonical URL. The database enforces uniqueness on both keys. A changed headline or permitted description updates the same article ID. Fixture reruns preserve existing registry permissions and article moderation state. The guest API checks integration status, display and storage permissions, matching rights versions, suppression, and expiry on every read. A partial index on `(published_at DESC, id DESC)` supports the keyset query.

The later schema will add article revisions, topics, stories and story membership, summary and embedding metadata, jobs, source ratings, and private account tables. Preserve article IDs across corrections and stable story IDs across administrative regrouping. Removal must suppress visibility before clearing dependent results.

## Operations

The migration command takes a database-scoped transaction lock, verifies existing filenames and checksums, and applies pending files in lexical order. Treat applied migrations as immutable and append a new numbered file for a change. The fixture importer has a separate transaction lock and reports inserted, updated, unchanged, and rejected records. It imports the local corpus in one transaction. Operational database errors roll back the attempt.

See the [decision record](decisions/0001-foundation.md), [OpenAPI contract](api/openapi.yaml), and [Latest API notes](api/latest-draft.md).
