import { defineConfig } from "vitest/config";
import path from "node:path";
import { existsSync } from "node:fs";

// Runs against the LOCAL test database from .env.local (a1_app role).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src"), "server-only": path.resolve(import.meta.dirname, "tests/stubs/empty.ts") } },
  test: { include: ["tests/integration/**/*.test.ts"], environment: "node", fileParallelism: false, testTimeout: 30_000 },
});
