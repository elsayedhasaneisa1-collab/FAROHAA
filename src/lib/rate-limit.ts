import { sql } from "drizzle-orm";
import { db } from "@/db";

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfter: number };

export const RATE_LIMITS = {
  login: { limit: 10, windowSeconds: 300 },
  signup: { limit: 5, windowSeconds: 900 },
  buy: { limit: 12, windowSeconds: 300 },
  topup: { limit: 5, windowSeconds: 3600 },
  admin: { limit: 40, windowSeconds: 300 },
  download: { limit: 20, windowSeconds: 300 },
} as const;

/**
 * Atomic DB-backed fixed-window limiter (see consume_rate_limit() in the migration).
 * Keys are hashed server-side so no PII (email/IP) is stored in clear text.
 */
export async function checkRateLimit(bucket: keyof typeof RATE_LIMITS, identifier: string): Promise<RateLimitResult> {
  const cfg = RATE_LIMITS[bucket];
  const key = `${bucket}:${await hashKey(identifier)}`;
  const result = await db.execute(sql`select public.consume_rate_limit(${key}, ${cfg.limit}, ${cfg.windowSeconds}) as r`);
  const rows = (result as unknown as { rows: { r: { allowed: boolean; hits: number; limit: number; retry_after: number } }[] }).rows;
  const r = rows?.[0]?.r;
  if (!r) return { allowed: false, remaining: 0, retryAfter: cfg.windowSeconds };
  return { allowed: Boolean(r.allowed), remaining: Math.max(0, r.limit - r.hits), retryAfter: Math.ceil(Number(r.retry_after) || 0) };
}

async function hashKey(value: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(value.toLowerCase().slice(0, 200)).digest("hex").slice(0, 40);
}
