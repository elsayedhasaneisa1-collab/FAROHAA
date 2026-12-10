import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const databaseUrl = (process.env.SUPABASE_DB_URL || process.env.DATABASE_URL)?.trim() || undefined;

function shouldUseSsl(connectionString: string | undefined): boolean {
  if (!connectionString) return false;
  const override = process.env.DATABASE_SSL?.trim().toLowerCase();
  if (override === "true" || override === "1" || override === "require") return true;
  if (override === "false" || override === "0" || override === "disable") return false;
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();
    if (sslMode === "disable") return false;
    if (sslMode === "require" || sslMode === "verify-ca" || sslMode === "verify-full") return true;
    return host.endsWith(".supabase.co") || host.endsWith(".supabase.com");
  } catch {
    return connectionString.includes("supabase.co") || connectionString.includes("supabase.com");
  }
}

export function isSupabaseDatabaseUrl(): boolean {
  return Boolean(databaseUrl && (databaseUrl.includes("supabase.co") || databaseUrl.includes("supabase.com")));
}

const poolMax = Number(process.env.DB_POOL_MAX);
const useSsl = shouldUseSsl(databaseUrl);

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    // pg opens connections on first use, so Next.js can build without production secrets.
    connectionString: databaseUrl,
    max: Number.isInteger(poolMax) && poolMax > 0 ? poolMax : 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === "true" } : undefined,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool, { schema });
