import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";
import { LOCAL_DB_DIR } from "./src/db/local";

// drizzle-kit does not read Next.js env files itself.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const databaseUrl = process.env.DATABASE_URL;
const shared = { dialect: "postgresql", schema: "./src/db/schema.ts", out: "./drizzle" } as const;

export default databaseUrl
  ? defineConfig({ ...shared, dbCredentials: { url: databaseUrl } })
  : defineConfig({ ...shared, driver: "pglite", dbCredentials: { url: LOCAL_DB_DIR } });
