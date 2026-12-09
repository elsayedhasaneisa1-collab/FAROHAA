import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ImageValidationError } from "@/lib/image-validate";
import { deleteUserMediaAsset, uploadAndRecordImage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Lists ONLY the currently authenticated user's active uploaded images. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "سجّل دخول الأول." }, { status: 401 });
  }

  const items = await db
    .select({
      id: mediaAssets.id,
      url: mediaAssets.url,
      provider: mediaAssets.provider,
      mimeType: mediaAssets.mimeType,
      sizeBytes: mediaAssets.sizeBytes,
      purpose: mediaAssets.purpose,
      giftId: mediaAssets.giftId,
      libraryId: mediaAssets.libraryId,
      createdAt: mediaAssets.createdAt,
    })
    .from(mediaAssets)
    .where(and(eq(mediaAssets.userId, user.id), eq(mediaAssets.status, "active")))
    .orderBy(desc(mediaAssets.createdAt))
    .limit(100);

  return NextResponse.json({ ok: true, items });
}

/**
 * Server-side unified image upload endpoint.
 * Validates + compresses the image, stores it in Supabase Storage when configured
 * (local /api/media fallback in dev), deduplicates by SHA-256, and records the URL.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "سجّل دخول الأول." }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "طلب غير صالح." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "اختار صورة." }, { status: 400 });
  }

  const purpose = form.get("purpose");
  const giftId = typeof form.get("giftId") === "string" ? String(form.get("giftId")) : null;
  const libraryId = typeof form.get("libraryId") === "string" ? String(form.get("libraryId")) : null;

  try {
    const result = await uploadAndRecordImage({ userId: user.id, file, purpose, giftId, libraryId });
    return NextResponse.json({
      ok: true,
      id: result.id,
      url: result.url,
      provider: result.provider,
      mimeType: result.mimeType,
      sizeBytes: result.sizeBytes,
      purpose: result.purpose,
      deduplicated: result.deduplicated,
    });
  } catch (error) {
    if (error instanceof ImageValidationError) {
      return NextResponse.json({ ok: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json(
      { ok: false, error: "حدث خطأ غير متوقع أثناء رفع الصورة. حاول مرة أخرى.", code: "UPLOAD_ERROR" },
      { status: 500 },
    );
  }
}

/** Soft-deletes an image owned by the authenticated user (and removes the stored object when possible). */
export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "سجّل دخول الأول." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ ok: false, error: "معرّف الصورة مطلوب." }, { status: 400 });
  }

  const result = await deleteUserMediaAsset(user.id, id);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: "الصورة غير موجودة." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, remoteDeleted: result.remoteDeleted });
}
