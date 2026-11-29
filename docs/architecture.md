# Foundation architecture

## Scope and data flow

The foundation starts an Express process and a PostgreSQL container. Express serves two operational probes. The readiness route calls PostgreSQL through a connection pool with bounded connection and check timeouts. A separate operator command migrates the database before the API serves catalog traffic. Liveness checks the HTTP process independently of the database.

```mermaid
flowchart LR
    Reader[Browser] --> API[Express JSON API]
    API -->|Reads catalog and owns account writes| DB[(PostgreSQL)]
    Sources[Approved sources and fixtures] --> Worker[Python ingestion and NLP]
    Worker -->|Owns catalog and processing writes| DB
    Worker -->|Eligible excerpts only| Model[Optional summary provider]
    Migrate[SQL migration command] --> DB
```

The browser, worker, and model integration in the diagram are planned. The database, migration command, and API probes are implemented. The browser will use a same-origin JSON API. Python will communicate with Express through durable catalog and job records in PostgreSQL. Deployment will use separate restricted database roles for migrations, the API, and the worker. Local development currently shares the Compose database account.

## Schema

| Current object | Ownership and purpose |
|---|---|
| `public.schema_migrations` | Migration runner. Filename primary key, SHA-256 checksum, and application timestamp. |
| `newslens` | Namespace for application tables. Readiness checks that this foundational schema is reachable. |

The ingestion slice will add `sources`, `source_integrations`, and `articles` under `newslens`. A source identifies a publisher. An integration describes input and approved capabilities. An article stores stable identity, original and canonical URLs, source FK, permitted display fields, UTC publication time, visibility, rights version, and content hash. Keep provider IDs scoped to the integration. Use a unique canonical identity and an index on `(published_at DESC, id DESC)` for stable feed pagination.

The later schema will add article revisions, topics, stories and story membership, summary and embedding metadata, jobs, source ratings, and private account tables. Preserve article IDs across corrections and stable story IDs across administrative regrouping. Removal must suppress visibility before clearing dependent results.

## Operations

The migration command takes a database-scoped transaction lock, verifies existing filenames and checksums, and applies pending files in lexical order. Treat applied migrations as immutable and append a new numbered file for a change. Confirm that operations such as backfills and online index builds fit the migration transaction model before adding them. The project currently has one baseline migration.

See the [decision record](decisions/0001-foundation.md), [implemented OpenAPI contract](api/openapi.yaml), and [planned ingestion API](api/latest-draft.md).
