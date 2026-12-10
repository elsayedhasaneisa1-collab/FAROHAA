import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { products } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { verifyDownloadTicket } from "@/lib/download-link";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSignedStorageUrl, extractStorageKey, MEDIA_BUCKET } from "@/lib/storage";
import { rpcRecordDownload, walletErrorMessage } from "@/lib/wallet";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCAL_MEDIA_RE = /^\/api\/media\/[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp|gif|avif)$/i;

/**
 * Paid file delivery:
 *  1. server session (auth.uid is set for the SQL function),
 *  2. short-lived HMAC download ticket bound to user + order,
 *  3. record_download() verifies a paid order + enforces the per-order limit,
 *  4. a short-lived signed URL (default 60s) is minted and returned as a redirect.
 * No public bucket, no long-lived link, no client-side authorization.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "سجّل الدخول أولاً" }, { status: 401 });

  const orderId = request.nextUrl.searchParams.get("order") ?? "";
  if (!UUID_RE.test(orderId)) {
    return NextResponse.json({ ok: false, error: "طلب غير صالح" }, { status: 400 });
  }

  const ticket = request.nextUrl.searchParams.get("t") ?? "";
  if (!verifyDownloadTicket(ticket, user.id, orderId)) {
    return NextResponse.json({ ok: false, error: "رابط التحميل منتهي أو غير صالح. حدّث الصفحة وحاول مرة أخرى." }, { status: 401 });
  }

  const limit = await checkRateLimit("download", user.id);
  if (!limit.allowed) {
    return NextResponse.json({ ok: false, error: "محاولات تحميل كثيرة، انتظر قليلاً" }, { status: 429 });
  }

  const fileIdxParam = request.nextUrl.searchParams.get("file");
  const fileIndex = fileIdxParam != null ? Number(fileIdxParam) : null;
  if (fileIndex !== null && (!Number.isInteger(fileIndex) || fileIndex < 0 || fileIndex > 20)) {
    return NextResponse.json({ ok: false, error: "رقم الملف غير صالح" }, { status: 400 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  let info: Awaited<ReturnType<typeof rpcRecordDownload>>;
  try {
    info = await rpcRecordDownload(user.id, orderId, ip);
  } catch (error) {
    return NextResponse.json({ ok: false, error: walletErrorMessage(error) }, { status: 403 });
  }

  let file = info?.file_url ?? "";
  if (fileIndex !== null && info?.product_id) {
    const [prod] = await db
      .select({ designFiles: products.designFiles })
      .from(products)
      .where(eq(products.id, info.product_id))
      .limit(1);
    const chosen = Array.isArray(prod?.designFiles) ? prod.designFiles[fileIndex] : undefined;
    if (!chosen) return NextResponse.json({ ok: false, error: "الملف المطلوب غير موجود" }, { status: 404 });
    file = chosen;
  }

  if (!file) return NextResponse.json({ ok: false, error: "لا يوجد ملف مرفق بهذا المنتج" }, { status: 404 });

  // Resolve either a raw "farha-media/..." key OR an "/api/media/file?key=..." proxy reference.
  const storageKey = extractStorageKey(file);
  if (storageKey) {
    if (!storageKey.startsWith(`${MEDIA_BUCKET}/`)) {
      return NextResponse.json({ ok: false, error: "ملف غير مصرح" }, { status: 403 });
    }
    const signed = await createSignedStorageUrl(storageKey, info.ttl_seconds ?? 60);
    if (!signed) return NextResponse.json({ ok: false, error: "تعذر إنشاء رابط التحميل" }, { status: 502 });
    return NextResponse.redirect(signed, {
      status: 307,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }

  // Legacy local fallback (/api/media/<hash>.<ext>)
  if (!file.includes("..") && LOCAL_MEDIA_RE.test(file)) {
    return NextResponse.redirect(new URL(file, request.url), {
      status: 307,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }

  // Legacy external HTTPS URL fallback (never protocol-relative // or javascript:)
  try {
    const parsed = new URL(file);
    if (parsed.protocol === "https:") {
      return NextResponse.redirect(parsed.href, {
        status: 307,
        headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
  } catch {
    // not a valid URL
  }

  return NextResponse.json({ ok: false, error: "رابط الملف غير صالح" }, { status: 400 });
}
