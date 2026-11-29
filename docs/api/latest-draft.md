# Latest feed API proposal

This contract is for the ingestion milestone and is pending architectural review.

## Guest Latest

`GET /api/v1/feed/latest?limit=20&cursor=…`

- Guest-accessible. Default page size 20, capped at 50.
- Sort by publication time and article ID descending. Encode both values in an opaque cursor and validate decoded values before querying.
- Read only visible, eligible records. Include fixture state per item so the frontend can label demonstration content.
- A successful page has `items` and `nextCursor`. The last page uses `null`. Each item exposes article ID, headline, optional permitted description, ISO 8601 publication timestamp, source ID and name, original URL or local fixture destination, and a fixture flag.
- Invalid input returns 400 with a stable error code and a request ID. An unavailable database returns a generic 503. A working but empty catalog returns 200 with empty items.

Keep the API public contract versioned under `/api/v1`. Add article detail, topic/source/region filters, and conditional caching as their corresponding UI and data requirements arrive. Account-specific routes will use a session-derived user ID and private caching rules.
