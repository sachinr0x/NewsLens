import { randomUUID } from "node:crypto";
import express from "express";
import type { Request, Response } from "express";
import { articleIdPattern, parseLatestQuery } from "./catalog.ts";
import type { Catalog } from "./catalog.ts";

export function createApp(checkReadiness: () => Promise<boolean>, catalog: Catalog) {
  const app = express();
  app.disable("x-powered-by");
  app.disable("etag");

  app.get("/api/v1/health", (_request, response) => {
    response.set("Cache-Control", "no-store").json({ status: "ok" });
  });

  app.get("/api/v1/readiness", async (_request, response) => {
    response.set("Cache-Control", "no-store");

    try {
      if (await checkReadiness()) {
        response.json({ status: "ready" });
        return;
      }
    } catch {
      // Report the dependency failure without returning connection details.
    }

    response.status(503).json({ status: "unavailable" });
  });

  app.get("/api/v1/feed/latest", async (request, response) => {
    response.set("Cache-Control", "no-store");
    const query = parseLatestQuery(request.query.limit, request.query.cursor);
    if (!query) {
      sendCatalogError(request, response, 400, "INVALID_FEED_QUERY");
      return;
    }
    try {
      response.json(await catalog.latest(query.limit, query.cursor));
    } catch {
      sendCatalogError(request, response, 503, "CATALOG_UNAVAILABLE");
    }
  });

  app.get("/api/v1/articles/:id", async (request, response) => {
    response.set("Cache-Control", "no-store");
    if (!articleIdPattern.test(request.params.id)) {
      sendCatalogError(request, response, 400, "INVALID_ARTICLE_ID");
      return;
    }
    try {
      const article = await catalog.article(request.params.id);
      if (!article) {
        sendCatalogError(request, response, 404, "ARTICLE_UNAVAILABLE");
        return;
      }
      response.json(article);
    } catch {
      sendCatalogError(request, response, 503, "CATALOG_UNAVAILABLE");
    }
  });

  app.get("/api/v1/stories", async (request, response) => {
    response.set("Cache-Control", "no-store");
    const query = parseLatestQuery(request.query.limit, undefined);
    if (!query || request.query.cursor !== undefined) {
      sendCatalogError(request, response, 400, "INVALID_STORY_QUERY");
      return;
    }
    try {
      response.json({ items: await catalog.stories(query.limit) });
    } catch {
      sendCatalogError(request, response, 503, "CATALOG_UNAVAILABLE");
    }
  });

  app.get("/api/v1/stories/:id", async (request, response) => {
    response.set("Cache-Control", "no-store");
    if (!articleIdPattern.test(request.params.id)) {
      sendCatalogError(request, response, 400, "INVALID_STORY_ID");
      return;
    }
    try {
      const story = await catalog.story(request.params.id);
      if (!story) {
        sendCatalogError(request, response, 404, "STORY_UNAVAILABLE");
        return;
      }
      response.json(story);
    } catch {
      sendCatalogError(request, response, 503, "CATALOG_UNAVAILABLE");
    }
  });

  return app;
}

function sendCatalogError(request: Request, response: Response, status: number, code: string) {
  const requestId = randomUUID();
  if (status === 503) {
    console.error(JSON.stringify({ requestId, route: request.route.path, code }));
  }
  response.status(status).json({ status, code, requestId });
}
