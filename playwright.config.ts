import { defineConfig } from "@playwright/test";

const apiOrigin = "http://127.0.0.1:3011";
const webOrigin = "http://127.0.0.1:5181";

export default defineConfig({
  testDir: "apps/web/e2e",
  use: {
    baseURL: webOrigin,
    ...(process.env.NEWSLENS_BROWSER_CHANNEL ? { channel: process.env.NEWSLENS_BROWSER_CHANNEL } : {}),
  },
  webServer: [
    { command: "npm start", url: `${apiOrigin}/api/v1/readiness`, env: { PORT: "3011", HOST: "127.0.0.1" } },
    {
      command: "node node_modules/vite/bin/vite.js apps/web --bypass-lock",
      url: webOrigin,
      env: { NEWSLENS_API_ORIGIN: apiOrigin, NEWSLENS_WEB_PORT: "5181" },
    },
  ],
});
