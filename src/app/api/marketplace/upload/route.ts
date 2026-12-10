import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Marketplace image uploads: product galleries, store logos/covers and buyer
// payment proofs. Images are validated + re-encoded and served through the
// existing /api/media/[file] route from data/uploads (same mechanism as gifts).
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);
const MAX_BYTES = 9 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "سجّل دخول الأول." }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "طلب غير صالح." }, { status: 400 });
  }

  const file = form.get("file");
  const kind = String(form.get("kind") ?? "product");
  if (!(file instanceof File)) return NextResponse.json({ ok: false, error: "اختار ملف صورة." }, { status: 400 });
  if (!ALLOWED.has(file.type)) return NextResponse.json({ ok: false, error: "نوع الصورة غير مدعوم (JPG / PNG / WebP)." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ ok: false, error: "حجم الصورة أكبر من 9 ميجابايت." }, { status: 400 });

  try {
    const input = Buffer.from(await file.arrayBuffer());
    const maxSize = kind === "logo" ? 640 : kind === "proof" ? 1400 : 1600;
    // GIFs are kept as-is to preserve animation; everything else is normalized.
    let out: Buffer;
    let ext: string;
    if (file.type === "image/gif") {
      out = input;
      ext = "gif";
    } else {
      out = await sharp(input, { failOn: "none" })
        .rotate()
        .resize({ width: maxSize, height: maxSize, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer();
      ext = "webp";
    }

    const filename = `mkt-${randomUUID().replace(/-/g, "").slice(0, 24)}.${ext}`;
    const dir = path.join(process.cwd(), "data", "uploads");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, filename), out);

    return NextResponse.json({ ok: true, url: `/api/media/${filename}`, kind });
  } catch {
    return NextResponse.json({ ok: false, error: "تعذر معالجة الصورة. جرّب صورة أخرى." }, { status: 422 });
  }
}
