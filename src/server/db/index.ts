import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { schema } from "./schema";

export type Database = NeonHttpDatabase<typeof schema>;

let cachedDb: Database | null = null;

/**
 * Returns a memoized Drizzle ORM database instance backed by Neon Serverless HTTP.
 * Throws explicitly when DATABASE_URL is missing so build-time static analysis stays safe.
 */
export function getDb(): Database {
  if (cachedDb) {
    return cachedDb;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is not configured. Set it in .env.local or deployment environment variables.",
    );
  }

  const sqlClient = neon(databaseUrl);
  cachedDb = drizzle(sqlClient, { schema });
  return cachedDb;
}

export * from "./schema";
