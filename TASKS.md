# NewsLens task backlog

| ID | Priority | Task | Depends on | Acceptance | Status |
|---|---|---|---|---|---|
| NL-001 | P0 | Review feasibility and proposed scope | Brief | Initial assessment and provider/compliance matrix reviewed | Complete |
| NL-002 | P0 | Create local foundation | NL-001 | Fresh PostgreSQL, health probes, and automated foundation checks | Complete |
| NL-003 | P0 | Review architecture at milestone boundary | NL-002 | Agree on the API, schema, runtime, and next slice | Complete |
| NL-004 | P0 | Implement fixture ingestion and guest Latest | NL-003 | Idempotent import, stable revisions, attributed API-backed feed, and browser smoke test | Complete |
| NL-005 | P1 | Review first external source | NL-003 | Document rights and obtain integration approval | Pending |
| NL-006 | P0 | Implement topics and event clustering | NL-004 | Measured cluster quality and comparison journey | Ready for review |
| NL-007 | P0 | Implement eligible asynchronous summaries | NL-006 | Validated output, budget, provenance, and outage behavior | Awaiting milestone approval |
| NL-008 | P0 | Implement identity, feedback, and feed ranking | NL-006 | Google login, user controls, bookmarks, distinct ranking, and account isolation | Pending |
| NL-009 | P0 | Implement source transparency, search, and bundles | NL-006 | Visible provenance, searchable catalog, and curated bundles | Pending |
| NL-010 | P0 | Harden and prepare challenge demo | NL-007, NL-008, NL-009 | Verified reader journeys, operational checks, and repeatable local demo | Pending |
