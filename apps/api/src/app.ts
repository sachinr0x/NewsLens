import express from "express";

export function createApp(checkReadiness: () => Promise<boolean>) {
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

  return app;
}
