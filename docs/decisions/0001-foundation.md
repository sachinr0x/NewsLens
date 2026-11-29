# ADR 0001 · Application and data foundation

**Status** · Implemented for foundation and awaiting milestone review

## Decision

Use an npm workspace for a React and TypeScript web app and an Express and TypeScript API on Node 24. Use Python 3.12 for a separate ingestion and NLP process. Share one PostgreSQL 18 database with one numbered SQL migration history. Start with the API and database package. Add the Python and browser packages with their first working feature.

## Alternatives

- A single Python API and worker would reduce language boundaries. The separate Express API fits the project's learning goals and keeps web concerns out of the pipeline.
- Prisma or Drizzle would improve TypeScript query ergonomics. Parameterized SQL and the native PostgreSQL drivers keep the shared schema and transaction boundaries explicit for both languages.
- Redis queues and a dedicated search service would add operational dependencies. Start with persisted PostgreSQL job state and full-text search when those features arrive. Reconsider if measured queue contention, relevance, or latency gives a reason to add infrastructure.
- A single route could serve as a health check. Distinct liveness and readiness let operators distinguish an API crash from a database outage or unapplied schema.
- A separate migration framework could manage metadata and history. The initial needs fit a small transactional SQL runner with checksums and database locking. Revisit if the deployment needs online index builds or multi-step backfills.

## Consequences

The SQL schema becomes a cross-language contract and both clients must be tested against it. The foundation uses a local shared database user. A deployment needs restricted database roles and secret configuration. Node's built-in type stripping runs the current TypeScript entry points, and TypeScript checks them independently. Migrations are a separate operation from application startup.
