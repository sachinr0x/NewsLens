# NewsLens

NewsLens is a news discovery and story comparison project. The current foundation provides a local PostgreSQL database, versioned migrations, and an Express API with liveness and readiness endpoints. See the [PRD](PRD.md), [roadmap](ROADMAP.md), and [architecture](docs/architecture.md) for planned reader features.

## Run locally

Use Node.js 24.2 or newer within major version 24, npm, and Docker Compose v2. Start Docker Desktop before running Compose on Windows. Python 3.12 is planned for ingestion and is optional for these commands.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
docker compose up -d --wait db
npm.cmd run db:migrate
npm.cmd run dev
```

On Linux or macOS use `cp -n .env.example .env` and `npm` in the equivalent commands. The sample values are for local development. If you change the database port or credentials, update `DATABASE_URL` to match. The app binds to `127.0.0.1:3000` and PostgreSQL to `127.0.0.1:5433` by default.

| Setting | Purpose |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Local Compose database initialization. These values apply when creating a new data volume. |
| `POSTGRES_PORT` | Local PostgreSQL port. |
| `DATABASE_URL` | Database connection string for the API, migration runner, and integration tests. |
| `HOST`, `PORT` | API bind address and port. |

Open [liveness](http://127.0.0.1:3000/api/v1/health) and [readiness](http://127.0.0.1:3000/api/v1/readiness). Liveness returns 200 while Express is serving. Readiness returns 200 after the base schema is reachable, or 503 when the schema or database is unavailable.

Run the migration command again to verify that there is nothing new to apply. Stop the API with Ctrl+C and run `docker compose stop db` when you are done. The database volume persists between runs.

## Checks

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:integration
```

The HTTP tests run without PostgreSQL. Integration tests use the local Compose account to create and clean up a uniquely named temporary database. Use a development database connection for those tests.

See [the OpenAPI contract](docs/api/openapi.yaml), [content decisions](docs/research/content-rights.md), [dependency licenses](docs/dependency-licenses.md), and [progress](PROGRESS.md). The foundation contains no news data or AI integration.
