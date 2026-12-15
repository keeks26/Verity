import { PGlite } from "@electric-sql/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { LOCAL_DB_DIR } from "./local";
import * as schema from "./schema";

type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

function createDatabase(): Database {
  const url = process.env.DATABASE_URL;
  if (url) {
    // Supabase's transaction pooler does not support prepared statements.
    return drizzlePostgres({ client: postgres(url, { prepare: false }), schema });
  }
  return drizzlePglite({ client: new PGlite(LOCAL_DB_DIR), schema });
}

// One instance per server process; survives dev hot reloads.
const globalForDb = globalThis as typeof globalThis & { verityDb?: Database };

/**
 * Opened on first use, not at import: `next build` imports route modules in
 * several workers, and opening the embedded database from each corrupts it.
 */
export function getDb(): Database {
  return (globalForDb.verityDb ??= createDatabase());
}
