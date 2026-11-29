# Latest feed API

This is the implemented guest catalog contract. See [OpenAPI](openapi.yaml) for response schemas.

## Guest Latest

`GET /api/v1/feed/latest?limit=20&cursor=…`

- Guest-accessible. Default page size 20. Specify an integer from 1 to 50 when overriding it.
- Sort by publication time and article ID descending. Encode both values in an opaque cursor and validate decoded values before querying.
- Read only visible, eligible records. Include fixture state per item so the frontend can label demonstration content.
- A successful page has `items` and `nextCursor`. The last page uses `null`. Each item exposes article ID, headline, optional permitted description, ISO 8601 publication timestamp, source ID and name, original URL or local fixture destination, and a fixture flag.
- Invalid input returns 400 with a stable error code and a request ID. An unavailable database returns a generic 503. A working but empty catalog returns 200 with empty items.

`GET /api/v1/articles/{id}` returns the same metadata for an eligible item. Fixture destinations use `/demo/articles/{id}`. An unknown or suppressed item returns 404. Topic/source/region filters and conditional caching are future changes. Account-specific routes will use a session-derived user ID and private caching rules.
