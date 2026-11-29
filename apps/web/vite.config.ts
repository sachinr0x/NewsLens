import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const env = loadEnv(mode, root, "PORT");
  const target = process.env.NEWSLENS_API_ORIGIN ?? `http://127.0.0.1:${env.PORT ?? 3000}`;
  const proxy = { "/api": target };

  return {
    plugins: [react()],
    cacheDir: process.env.PLAYWRIGHT_TEST ? "node_modules/.vite-test" : undefined,
    server: {
      host: "127.0.0.1",
      port: Number(process.env.NEWSLENS_WEB_PORT ?? 5173),
      strictPort: true,
      proxy,
    },
    preview: { host: "127.0.0.1", proxy },
  };
});
