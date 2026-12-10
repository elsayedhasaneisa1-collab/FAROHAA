import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createSignedStorageUrl, parseSafeStorageKey, PROOFS_BUCKET } from "@/lib/storage";
import { getAppRole } from "@/lib/wallet";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Private-storage proxy.
 *  - payment proofs (farha-pied)  -> admin only
 *  - design files / paid content  -> admin or uploading seller only; buyers MUST use /api/download
 *  - catalogue / gift images      -> public/ assets inside farha-media
 */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("key") ?? "";
  const parsed = parseSafeStorageKey(raw);
  if (!parsed) {
    return NextResponse.json({ ok: false, error: "ملف غير صالح" }, { status: 400 });
  }

  const { bucket, key, fullKey } = parsed;
  const isProof = bucket === PROOFS_BUCKET;
  const isPrivateAsset = key.startsWith("private/") || !key.startsWith("public/");

  if (isProof || isPrivateAsset) {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, error: "غير مصرح" }, { status: 401 });
    const role = await getAppRole(user.id);
    const isAdmin = role === "admin" || user.role === "owner" || user.role === "admin";
    if (isProof) {
      if (!isAdmin) return NextResponse.json({ ok: false, error: "غير مصرح" }, { status: 403 });
    } else {
      // Allow the uploading seller to preview their own design file in the editor; everyone else uses /api/download.
      const isUploader = key.startsWith(`private/${user.id}/`);
      if (!isAdmin && !isUploader) {
        return NextResponse.json({ ok: false, error: "استخدم صفحة تحميلاتك" }, { status: 403 });
      }
    }
  }

  const ttl = isProof || isPrivateAsset ? 120 : 3600;
  const signed = await createSignedStorageUrl(fullKey, ttl);
  if (!signed) {
    return NextResponse.json({ ok: false, error: "الملف غير متاح" }, { status: 404 });
  }
  return NextResponse.redirect(signed, {
    status: 307,
    headers: {
      "Cache-Control": isProof || isPrivateAsset ? "no-store" : "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
