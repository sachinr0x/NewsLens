# NewsLens progress

## 30 November 2026 · Milestone 3

**Status** · Topic classification and coverage comparison are verified locally and ready for review.

- The fixture importer records reporting origin. The grouping CLI assigns topics and story IDs using eligible fixture metadata and skips unchanged assignments on rerun.
- The Stories index and detail page add an attributed headline, side-by-side coverage, and a chronological timeline. The library example shows three publishing outlets and two reporting origins because one outlet ran a syndicated copy.
- The operator CLI supports pinned moves and splits, audited merges, and aliases for old story links. Story titles and counts use eligible articles only, including after rights revocation or an input update.

| Check | Result |
|---|---|
| Database migration, fixture import, story processing, and reruns | 11 articles and 9 stories on fresh data. A repeat processing run did zero work. |
| Lint, type checking, and production web build | Passed |
| Node HTTP and PostgreSQL tests | 5 passed, including merged aliases and omission of ineligible or stale story members. |
| Python tests | 3 passed, including story corrections, pinned reprocessing, and labeled matching cases. |
| Chromium smoke tests and visual review | 4 passed. Checked Latest navigation, demo attribution, keyboard access, and desktop and mobile comparison. |
| Pairwise evaluation | 9/10 labeled pairs matched on 22 synthetic articles. Precision 100%, recall 90%, F1 94.7%. One strongly paraphrased pair was split. |

The processor uses local lexical matching with the existing dependencies. Its 72-hour candidate window and 180-representative cap bound per-article search. Classification and grouping currently run on demand for fixture integrations. Neighboring topics, unnamed entities, widely separated coverage, and paraphrases remain difficult cases.

For review, follow the article hash through ingestion, grouping, and public reads. Useful interview questions include how separate publication and origin counts affect ranking, how to prevent stale cluster labels, and which failure cases would justify adding embeddings. See the [design, run commands, and evaluation](docs/story-clustering.md).

## 29 November 2026 · Milestone 2

**Status** · Working guest Latest slice ready for review.

### Completed

- Added a Python 3.12 fixture CLI, a four-publication registry, and a catalog migration. The ten project-owned demo articles are labeled and use reserved fictional publisher origins.
- Normalized timestamps and canonical URLs, preserved stable article IDs on corrections, and enforced provider-key and canonical-URL uniqueness. Invalid articles are rejected individually within a valid fixture file.
- Added Latest and article endpoints, cursor pagination, and rights checks on API reads. A local demo source route uses the same stored metadata.
- Added a responsive React feed with a text-first layout, system color scheme, publication attribution, loading and empty states, retry controls, and keyboard navigation.

### Verification

| Check | Result |
|---|---|
| `npm run db:migrate` and `npm run ingest:fixtures` twice | Catalog migration applied. First run inserted 10, second run returned 10 unchanged. |
| `npm run lint`, `npm run typecheck`, and `npm run build` | Passed |
| `npm test` and `npm run test:integration` | Four health tests and one PostgreSQL integration test passed. The database test covers pagination at tied and microsecond timestamps, visibility restrictions, migration concurrency, and history mismatch. |
| `npm run test:pipeline` | One PostgreSQL integration test passed. It covers malformed inputs, exact duplicates, timezone conversion, stable corrections, and disabled source rejection. |
| `npm run test:e2e` | Three local Chromium tests passed, covering actual API data, pagination, attribution, mobile keyboard navigation, and loading, failure, retry and empty states. |
| Visual review | Checked desktop, mobile light and dark, and the demo attribution route in Chromium. |

### Decisions and current limits

- Store both original and canonical fixture URLs. The public link points to a local view because the source domains are fictional. Fixture content is the only enabled data source.
- Latest uses a compound cursor with a full PostgreSQL timestamp and an article UUID. Offset pagination would be simpler but could skip or repeat rows when new items arrive between pages. An index on the same sort order supports bounded reads. The feed has no snapshot isolation across separate page requests.
- The fixture importer is a one-shot command. This keeps local setup credential-free and avoids running an idle scheduler. A transaction lock serializes fixture runs, and database constraints protect durable identity.
- No external data or infrastructure charges are needed for this slice. The hosted workflow is configured and awaits its first hosted run.

### Learning notes

- Follow `demo.json` through normalization and the importer transaction, then trace the SQL catalog query and the React relative fetch. Browser times use the device timezone while PostgreSQL stores instants.
- Interview prompts: Why keep both a canonical URL and a provider key? How does a compound cursor handle articles published at the same time? How should a source revocation affect both the feed and a directly shared article link?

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
