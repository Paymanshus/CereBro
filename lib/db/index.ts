import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/lib/db/schema";

/**
 * Lazy Postgres client. Reads DATABASE_URL (Supabase connection string). Kept
 * lazy so building/running the UI with seed data doesn't require a database.
 */
let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  if (_db) return _db;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add your Supabase connection string to .env.local.",
    );
  }
  const client = postgres(url, { prepare: false }); // Supabase pooler-friendly
  _db = drizzle(client, { schema });
  return _db;
}

export { schema };
