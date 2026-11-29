# NewsLens progress

## 29 November 2026 · Milestone 1

**Status** · Verified locally and awaiting architecture review.

### Completed

- Initialized the local Git repository on `main`.
- Added an npm workspace, the Express health probes, and an OpenAPI contract.
- Started PostgreSQL 18.7 with Compose on localhost. Added a tracked baseline migration and a runner that serializes concurrent executions, verifies history checksums, and applies pending migrations transactionally.
- Added local setup, product requirements, roadmap, backlog, content and license decisions, and a draft Latest API contract.
- Added a GitHub Actions workflow. The commands ran locally. The hosted workflow will be verified if repository publication is approved.

### Verification

| Check | Result |
|---|---|
| `docker compose config --quiet` and `docker compose up -d --wait db` | Valid configuration and healthy PostgreSQL 18.7 |
| `npm ci` | Clean install on Node 24.22.3 and npm 11.19.1 |
| `py -3.12 -m venv .venv` | Python 3.12.6 virtual environment created and its pip ran successfully despite a startup warning from the base runtime. |
| `npm run db:migrate` twice | First call applied the baseline. Second call reported the database up to date. |
| `npm run lint` and `npm run typecheck` | Passed |
| `npm test` | Four HTTP tests passed |
| `npm run test:integration` | One PostgreSQL integration test passed, covering first run, concurrent reruns, and detection of changed history |
| Live HTTP with PostgreSQL restart | Liveness stayed at 200. Readiness changed from 200 to 503 and recovered to 200. |
| `npm audit --audit-level=low` | npm reported zero known vulnerabilities |

### Decisions and current limits

- Verified with a portable Node 24 installation in Local AppData because the default shell has Node 22. The default Node installation and system PATH were left in place.
- The API and migration command use the same local Compose account. Separate restricted roles belong to deployment configuration.
- The React app, Python ingestion worker, and catalog tables begin in Milestone 2 after architecture review. Provider enablement is a separate decision.

### Learning notes

- Liveness asks whether a process can answer requests. Readiness asks whether that process can do its normal job with the dependencies and schema currently available.
- PostgreSQL's advisory transaction lock serializes migration runners even during first setup. A checksum makes edits to history detectable. Applying changes and writing history inside the same transaction means a failed migration does not leave a successful record.
- Interview prompts: Why should liveness survive a database outage? How do concurrent deployment processes avoid applying the same migration twice? When would database role separation become important?
