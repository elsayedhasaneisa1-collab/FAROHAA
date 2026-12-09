import { and, count, eq, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MediaUploadError,
  getImageProvider,
  sha256Hex,
  shouldFallbackToLocal,
  storeLocally,
  uploadToCatbox,
  type AllowedImageType,
  type ImageProvider,
} from "@/lib/media-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 30; // uploads per user per window (respects the image host's limits)

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

// Image upload for gifts / memories / customization. The file goes to the configured
// image provider (Catbox by default) and the resulting URL is stored in the database.
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail("سجّل دخول الأول.", 401);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("طلب غير صالح.", 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) return fail("اختار صورة.", 400);
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return fail("نوع الصورة غير مدعوم. المسموح: JPG, PNG, WEBP, GIF, AVIF.", 400);
  }
  if (file.size <= 0) return fail("الصورة فاضية.", 400);
  if (file.size > MAX_IMAGE_BYTES) {
    return fail(`الصورة أكبر من ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} ميجا.`, 413);
  }

  const buffer = await file.arrayBuffer();
  const sha256 = sha256Hex(buffer);

  try {
    // 1) Do not upload the same image again: reuse the stored URL for identical content.
    const [existing] = await db
      .select({ url: mediaAssets.url, provider: mediaAssets.provider })
      .from(mediaAssets)
      .where(eq(mediaAssets.sha256, sha256))
      .limit(1);
    if (existing) {
      return NextResponse.json({ ok: true, url: existing.url, provider: existing.provider, deduplicated: true });
    }

    // 2) Per-user rate limit.
    const [{ value }] = await db
      .select({ value: count() })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.ownerId, user.id), gte(mediaAssets.createdAt, new Date(Date.now() - RATE_WINDOW_MS))));
    if (value >= RATE_LIMIT) {
      return fail("رفعت صور كتير في وقت قصير. استنى شوية وجرّب تاني.", 429);
    }
  } catch {
    return fail("تعذّر الوصول لقاعدة البيانات. تأكد من تنفيذ ملف supabase/schema.sql.", 500);
  }

  // 3) Upload to the image provider.
  const input = {
    buffer,
    filename: file.name.replace(/[^\w.\-]+/g, "_").slice(0, 80) || "image",
    mime: file.type as AllowedImageType,
  };
  const provider: ImageProvider = getImageProvider();
  let url: string;
  let usedProvider: ImageProvider = provider;
  try {
    url = provider === "catbox" ? await uploadToCatbox(input) : await storeLocally(input);
  } catch (error) {
    if (provider === "catbox" && shouldFallbackToLocal()) {
      try {
        url = await storeLocally(input);
        usedProvider = "local";
      } catch {
        return fail("تعذّر حفظ الصورة. جرّب تاني.", 500);
      }
    } else if (error instanceof MediaUploadError) {
      return fail(error.message, error.status);
    } else {
      return fail("فشل رفع الصورة. جرّب تاني.", 502);
    }
  }

  // 4) Persist the resulting URL (ignore a concurrent insert of the same content).
  try {
    await db
      .insert(mediaAssets)
      .values({
        ownerId: user.id,
        sha256,
        url,
        provider: usedProvider,
        mimeType: file.type,
        sizeBytes: file.size,
        originalName: file.name.slice(0, 120),
      })
      .onConflictDoNothing({ target: mediaAssets.sha256 });
    const [row] = await db.select({ url: mediaAssets.url }).from(mediaAssets).where(eq(mediaAssets.sha256, sha256)).limit(1);
    return NextResponse.json({ ok: true, url: row?.url ?? url, provider: usedProvider, deduplicated: false });
  } catch {
    return fail("تم رفع الصورة لكن تعذّر حفظ رابطها في قاعدة البيانات. جرّب تاني.", 500);
  }
}
