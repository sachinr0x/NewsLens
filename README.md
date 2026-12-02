# NewsLens

NewsLens is a news discovery and story comparison project. Its demo imports 11 labeled articles from fictional publications, classifies their topics, groups coverage of the same event, and displays Latest and Stories views in React. See the [PRD](PRD.md), [roadmap](ROADMAP.md), and [architecture](docs/architecture.md) for the full product scope.

## Run locally

Use Node.js 24.2 or newer within major version 24, npm, Python 3.12, and Docker Compose v2. Start Docker Desktop before running Compose on Windows.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
if (-not (Test-Path .venv)) { py -3.12 -m venv .venv }
& '.\.venv\Scripts\python.exe' -m pip install -e './services/news-pipeline[dev]'
docker compose up -d --wait db
npm.cmd run db:migrate
npm.cmd run ingest:fixtures
npm.cmd run stories:process
npm.cmd run dev
```

In a second terminal at the repository root, run `npm.cmd run dev:web` and open [Latest](http://127.0.0.1:5173/). Vite forwards `/api` requests to the local API. On Linux or macOS use `cp -n .env.example .env`, `npm`, `python3.12 -m venv .venv`, and `.venv/bin/python` in the equivalent commands.

The sample environment values are for local development. If you change the database port or credentials, update `DATABASE_URL` to match. Express binds to `127.0.0.1:3000` and PostgreSQL to `127.0.0.1:5433` by default.

| Setting                                                   | Purpose                                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Local Compose database initialization. These values apply when creating a new data volume. |
| `POSTGRES_PORT`                                         | Local PostgreSQL port.                                                                     |
| `DATABASE_URL`                                          | Database connection string for the API, migration runner, and integration tests.           |
| `HOST`, `PORT`                                        | API bind address and port.                                                                 |

Open [liveness](http://127.0.0.1:3000/api/v1/health), [readiness](http://127.0.0.1:3000/api/v1/readiness), and [Latest JSON](http://127.0.0.1:3000/api/v1/feed/latest?limit=2). Liveness returns 200 while Express is serving. Readiness returns 200 when the article catalog is reachable, or 503 when the catalog or database is unavailable.

Run `npm.cmd run ingest:fixtures` and `npm.cmd run stories:process` again to confirm that unchanged articles keep their IDs and assignments. Open [Stories](http://127.0.0.1:5173/stories) and choose **After-hours study desks are drawing a different crowd**. You should see three publications, two known reporting origins, and a labeled syndicated copy. Use **Open demo source** to inspect attribution. To exercise an empty feed, open the UI after migrating a fresh database and before importing fixtures. To exercise a retryable failure, stop the local API, refresh the web page, restart the API, and choose **Try again**. Stop the development servers with Ctrl+C and run `docker compose stop db` when you are done. The database volume persists between runs.

Use `npm.cmd run ingest:fixtures -- --file path/to/fixtures.json` to import another project-owned fixture file with the same structure as the [bundled demo corpus](services/news-pipeline/newslens_pipeline/demo.json). Article URLs must use the source-specific reserved demo host. Valid records from a file with malformed articles still import and the command reports rejected rows.

## Checks

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:integration
npm.cmd run test:pipeline
npm.cmd run stories:evaluate
npm.cmd run build
npm.cmd exec -- playwright install chromium
npm.cmd run test:e2e
```

The HTTP tests run without PostgreSQL. Integration tests use the local Compose account to create and clean up temporary databases. Browser tests use the 11 bundled fixtures already imported and processed in the development database and launch their own local API and web servers.

See the [OpenAPI contract](docs/api/openapi.yaml), [grouping design, evaluation, and correction commands](docs/story-clustering.md), [content decisions](docs/research/content-rights.md), [dependency licenses](docs/dependency-licenses.md), and [progress](PROGRESS.md).
