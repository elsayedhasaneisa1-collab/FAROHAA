import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Short-lived download tickets. The DB already verifies ownership and counts
 * downloads; this HMAC adds a time bound so a copied URL cannot be reused
 * indefinitely. Secret never reaches the browser.
 */
function secret(): string | Buffer {
  const explicit = process.env.DOWNLOAD_TOKEN_SECRET?.trim();
  if (explicit) return explicit;
  const fallback =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "development-only-download-secret";
  return createHash("sha256").update(`farha-download-ticket-v1:${fallback}`).digest();
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createDownloadTicket(userId: string, orderId: string, ttlSeconds = 300, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + Math.max(30, ttlSeconds);
  const payload = `${orderId}.${userId}.${exp}`;
  return `${exp}.${sign(payload)}`;
}

export function verifyDownloadTicket(ticket: string, userId: string, orderId: string, now = Date.now()): boolean {
  const parts = (ticket || "").split(".");
  if (parts.length !== 2) return false;
  const [expRaw, signature] = parts;
  if (!/^\d+$/.test(expRaw) || !signature) return false;
  const exp = Number(expRaw);
  if (!Number.isSafeInteger(exp)) return false;
  if (exp * 1000 <= now) return false;
  const expected = sign(`${orderId}.${userId}.${exp}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
