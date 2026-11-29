import { createApp } from "./app.ts";
import { createCatalog } from "./catalog.ts";
import { checkDatabaseReadiness, createDatabasePool } from "./database.ts";

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT must be an integer from 1 to 65535");
}

const pool = createDatabasePool();
const app = createApp(() => checkDatabaseReadiness(pool), createCatalog(pool));
const server = app.listen(port, host, () => {
  console.log(`NewsLens API listening on http://${host}:${port}`);
});

function shutdown() {
  server.close(async () => {
    await pool.end();
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
