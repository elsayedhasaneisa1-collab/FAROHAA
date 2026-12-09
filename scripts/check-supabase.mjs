#!/usr/bin/env node
// Connectivity check for the configured database (local Postgres or Supabase) and,
// when SUPABASE_URL is set, for the Supabase Auth endpoint.
// Usage: node scripts/check-supabase.mjs   (loads .env)

import "dotenv/config";
import pg from "pg";

const { Client } = pg;
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const sslMode = (process.env.DATABASE_SSL ?? "").trim().toLowerCase();
const ssl =
  sslMode === "true" || sslMode === "require"
    ? { rejectUnauthorized: false }
    : sslMode === "strict" || sslMode === "verify-full"
      ? { rejectUnauthorized: true }
      : undefined;

const client = new Client({ connectionString: url, ssl, connectionTimeoutMillis: 15_000 });
try {
  await client.connect();
  const info = await client.query("select current_database() as db, current_user as usr, version() as version");
  console.log("DB connected:", info.rows[0].db, "as", info.rows[0].usr);
  console.log("Version:", info.rows[0].version.split(",")[0]);

  const tables = await client.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by 1",
  );
  console.log("Tables:", tables.rows.map((r) => r.table_name).join(", ") || "(none)");

  const rls = await client.query(
    "select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1",
  );
  const withoutRls = rls.rows.filter((r) => !r.relrowsecurity).map((r) => r.relname);
  console.log("RLS disabled on:", withoutRls.length ? withoutRls.join(", ") : "(none — all enabled)");

  for (const table of ["users", "gifts", "templates", "media_assets", "orders"]) {
    const exists = tables.rows.some((r) => r.table_name === table);
    if (!exists) continue;
    const { rows } = await client.query(`select count(*)::int as n from public.${table}`);
    console.log(`  ${table}: ${rows[0].n} rows`);
  }
} catch (error) {
  console.error("DB connection failed:", error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}

const supabaseUrl = process.env.SUPABASE_URL?.trim();
if (supabaseUrl) {
  const key = process.env.SUPABASE_ANON_KEY?.trim() ?? "";
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/health`, { headers: { apikey: key } });
    console.log("Supabase Auth health:", res.status, res.ok ? "OK" : await res.text().catch(() => ""));
    if (!res.ok) process.exitCode = 1;
  } catch (error) {
    console.error("Supabase Auth unreachable:", error.message);
    process.exitCode = 1;
  }
} else {
  console.log("SUPABASE_URL not set — skipped Supabase Auth check.");
}
