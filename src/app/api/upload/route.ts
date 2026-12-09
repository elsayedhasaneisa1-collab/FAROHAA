import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { CatboxUploadError, deleteUserMediaAsset, uploadAndRecordImage } from "@/lib/catbox";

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
 * Server-side unified image upload endpoint backed by Catbox API.
 * Validates file type/signature/size, deduplicates via SHA-256, and records the
 * resulting URL in PostgreSQL/Supabase (public.media_assets).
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
    const result = await uploadAndRecordImage({
      userId: user.id,
      file,
      purpose,
      giftId,
      libraryId,
    });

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
    if (error instanceof CatboxUploadError) {
      return NextResponse.json({ ok: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json(
      { ok: false, error: "حدث خطأ غير متوقع أثناء رفع الصورة. حاول مرة أخرى.", code: "UPLOAD_ERROR" },
      { status: 500 },
    );
  }
}

/** Soft-deletes an image owned by the authenticated user (and deletes from Catbox if userhash is set and unreferenced). */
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
