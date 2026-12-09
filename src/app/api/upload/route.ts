import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { MAX_SOURCE_IMAGE_BYTES } from "@/lib/media-config";
import { MediaUploadError, checkUploadRateLimit, deleteUserMediaAsset, uploadAndRecordImage } from "@/lib/media-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "سجّل دخول الأول." }, { status: 401 });
  const items = await db.select({
    id: mediaAssets.id, url: mediaAssets.url, provider: mediaAssets.provider,
    mimeType: mediaAssets.mimeType, sizeBytes: mediaAssets.sizeBytes, purpose: mediaAssets.purpose,
    giftId: mediaAssets.giftId, libraryId: mediaAssets.libraryId, createdAt: mediaAssets.createdAt,
  }).from(mediaAssets).where(and(eq(mediaAssets.userId, user.id), eq(mediaAssets.status, "active"))).orderBy(desc(mediaAssets.createdAt)).limit(100);
  return NextResponse.json({ ok: true, items }, { headers: { "Cache-Control": "private, no-store" } });
}

/** Bounds the entire multipart request, even when Content-Length is omitted. */
async function readBoundedForm(request: Request): Promise<FormData> {
  const max = MAX_SOURCE_IMAGE_BYTES + 1024 * 1024;
  if (Number(request.headers.get("content-length")) > max) throw new MediaUploadError("الطلب أكبر من الحد المسموح.", 413, "FILE_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) throw new MediaUploadError("اختار صورة.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) { await reader.cancel(); throw new MediaUploadError("أقصى حجم للصورة 8 ميجابايت.", 413, "FILE_TOO_LARGE"); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return await new Response(bytes, { headers: { "Content-Type": request.headers.get("content-type") || "" } }).formData();
  } catch (error) {
    if (error instanceof MediaUploadError) throw error;
    throw new MediaUploadError("صيغة طلب الرفع غير صالحة.", 400, "INVALID_FORM");
  } finally { reader.releaseLock(); }
}

function errorResponse(error: unknown) {
  if (error instanceof MediaUploadError) return NextResponse.json({ ok: false, error: error.message, code: error.code }, { status: error.status });
  return NextResponse.json({ ok: false, error: "تعذر حفظ الصورة حالياً. جرّب تاني؛ لم نعرض رابطاً وهمياً.", code: "UPLOAD_ERROR" }, { status: 500 });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "سجّل دخول الأول." }, { status: 401 });
  try {
    checkUploadRateLimit(user.id);
    const form = await readBoundedForm(request);
    const file = form.get("file");
    if (!(file instanceof File)) throw new MediaUploadError("اختار صورة.", 400, "MISSING_FILE");
    const result = await uploadAndRecordImage({
      userId: user.id, file, purpose: form.get("purpose"),
      giftId: typeof form.get("giftId") === "string" ? String(form.get("giftId")) : null,
      libraryId: typeof form.get("libraryId") === "string" ? String(form.get("libraryId")) : null,
    });
    return NextResponse.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "سجّل دخول الأول." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!id) return NextResponse.json({ ok: false, error: "معرّف الصورة مطلوب." }, { status: 400 });
  try {
    const result = await deleteUserMediaAsset(user.id, id);
    if (!result.ok) return NextResponse.json({ ok: false, error: "الصورة غير موجودة." }, { status: 404 });
    return NextResponse.json(result);
  } catch (error) { return errorResponse(error); }
}
