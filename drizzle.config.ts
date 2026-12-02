import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL_UNPOOLED && !process.env.DATABASE_URL) {
  for (const envFile of [".env", ".env.local"]) {
    if (existsSync(envFile)) {
      try {
        process.loadEnvFile(envFile);
      } catch {
        // Ignore unreadable local env files; shell-injected env still applies.
      }
      if (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL) {
        break;
      }
    }
  }
}

export default defineConfig({
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // Migrations require the direct (non-pooled) Neon connection string.
    url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "",
  },
  strict: true,
  verbose: true,
});
