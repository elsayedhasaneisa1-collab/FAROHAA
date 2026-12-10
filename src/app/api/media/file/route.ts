import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAppRole } from "@/lib/wallet";
import { createSignedStorageUrl, MEDIA_BUCKET, PROOFS_BUCKET } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Private-storage proxy.
 *  - payment proofs (farha-pied)  -> admin only
 *  - design files / paid content  -> never here (served by /api/download after purchase)
 *  - catalogue images             -> public marketing assets inside farha-media
 */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("key") ?? "";
  const [bucket, ...rest] = raw.split("/");
  const key = rest.join("/");
  if (!bucket || !key || (bucket !== MEDIA_BUCKET && bucket !== PROOFS_BUCKET)) {
    return NextResponse.json({ ok: false, error: "ملف غير صالح" }, { status: 400 });
  }

  if (key.startsWith("private/") || bucket === PROOFS_BUCKET) {
    const user = await getCurrentUser();
    const isProof = bucket === PROOFS_BUCKET;
    if (!user) return NextResponse.json({ ok: false, error: "غير مصرح" }, { status: 401 });
    if (isProof) {
      const role = await getAppRole(user.id);
      if (role !== "admin") return NextResponse.json({ ok: false, error: "غير مصرح" }, { status: 403 });
    } else {
      // Paid assets must be fetched via /api/download so the download is counted.
      return NextResponse.json({ ok: false, error: "استخدم صفحة تحميلاتك" }, { status: 403 });
    }
  }

  const signed = await createSignedStorageUrl(`${bucket}/${key}`, 3600);
  if (!signed) {
    return NextResponse.json({ ok: false, error: "الملف غير متاح" }, { status: 404 });
  }
  return NextResponse.redirect(signed, {
    status: 307,
    headers: { "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
}
