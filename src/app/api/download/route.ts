import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSignedStorageUrl } from "@/lib/storage";
import { verifyDownloadTicket } from "@/lib/download-link";
import { rpcRecordDownload, walletErrorMessage } from "@/lib/wallet";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

/**
 * Paid file delivery:
 *  1. server session (auth.uid is set for the SQL function),
 *  2. record_download() verifies a paid order + enforces the per-order limit,
 *  3. a short-lived signed URL (default 60s) is minted and returned as a redirect.
 * No public bucket, no long-lived link, no client-side authorization.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "سجّل الدخول أولاً" }, { status: 401 });

  const orderId = request.nextUrl.searchParams.get("order") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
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

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  let info: Awaited<ReturnType<typeof rpcRecordDownload>>;
  try {
    info = await rpcRecordDownload(user.id, orderId, ip);
  } catch (error) {
    return NextResponse.json({ ok: false, error: walletErrorMessage(error) }, { status: 403 });
  }

  const file = info?.file_url ?? "";
  if (!file) return NextResponse.json({ ok: false, error: "لا يوجد ملف مرفق بهذا المنتج" }, { status: 404 });

  // Supabase object keys look like "bucket/path/file"; app-local URLs start with "/".
  if (!file.startsWith("/") && file.includes("/")) {
    const signed = await createSignedStorageUrl(file, info.ttl_seconds ?? 60);
    if (!signed) return NextResponse.json({ ok: false, error: "تعذر إنشاء رابط التحميل" }, { status: 502 });
    return NextResponse.redirect(signed, {
      status: 307,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }

  return NextResponse.redirect(new URL(file, request.url), {
    status: 307,
    headers: { "Cache-Control": "no-store" },
  });
}
