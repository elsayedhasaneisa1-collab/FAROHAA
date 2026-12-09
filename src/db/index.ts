import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

// Supabase (and most managed Postgres) requires TLS. DATABASE_SSL=true matches
// `sslmode=require` (no certificate verification); DATABASE_SSL=strict verifies the chain.
const sslMode = (process.env.DATABASE_SSL ?? "").trim().toLowerCase();
const ssl =
  sslMode === "true" || sslMode === "require"
    ? { rejectUnauthorized: false }
    : sslMode === "strict" || sslMode === "verify-full"
      ? { rejectUnauthorized: true }
      : undefined;

const poolMax = Math.min(50, Math.max(1, Number(process.env.DATABASE_POOL_MAX ?? 10) || 10));

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
    ssl,
    max: poolMax,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
