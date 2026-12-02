import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";

const emptyCatalog = {
  latest: async () => ({ items: [], nextCursor: null }),
  article: async () => null,
  stories: async () => [],
  story: async () => null,
};

describe("health endpoints", () => {
  it("reports liveness even if PostgreSQL checks fail", async () => {
    const app = createApp(() => Promise.reject(new Error("Database offline")), emptyCatalog);

    await request(app).get("/api/v1/health")
      .expect("Cache-Control", "no-store")
      .expect(200, { status: "ok" });
  });

  it("reports readiness when dependencies pass", async () => {
    const app = createApp(() => Promise.resolve(true), emptyCatalog);

    await request(app).get("/api/v1/readiness")
      .expect("Cache-Control", "no-store")
      .expect(200, { status: "ready" });
  });

  it("returns 503 when the schema is unavailable", async () => {
    const app = createApp(() => Promise.resolve(false), emptyCatalog);

    await request(app).get("/api/v1/readiness")
      .expect(503, { status: "unavailable" });
  });

  it("omits internal details when a database check throws", async () => {
    const app = createApp(() => Promise.reject(new Error("Private dependency details")), emptyCatalog);

    const response = await request(app).get("/api/v1/readiness")
      .expect(503, { status: "unavailable" });
    expect(response.text).not.toContain("Private dependency details");
  });
});
