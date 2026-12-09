import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { MediaUploadError, canReadMedia, createMediaReadUrl } from "@/lib/media-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const PRIVATE_ID = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/i;
const LEGACY_FILE = /^[a-z0-9]{20}\.(jpg|jpeg|png|webp|gif|avif)$/i;
const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", avif: "image/avif" };

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const match = PRIVATE_ID.exec(file);
  if (match) {
    const [asset] = await db.select().from(mediaAssets).where(and(eq(mediaAssets.id, match[1]), eq(mediaAssets.provider, "supabase"), eq(mediaAssets.status, "active"))).limit(1);
    if (!asset) return new NextResponse("Not found", { status: 404 });
    const viewer = await getCurrentUser();
    if (!(await canReadMedia(asset, viewer?.id))) return new NextResponse("Not found", { status: 404 });
    try {
      return NextResponse.redirect(await createMediaReadUrl(asset), {
        status: 302,
        headers: { "Cache-Control": "private, max-age=30", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" },
      });
    } catch (error) {
      return new NextResponse("Image unavailable", { status: error instanceof MediaUploadError ? error.status : 502 });
    }
  }

  // Read-only compatibility for images uploaded before Supabase Storage was introduced.
  // No new local uploads and no Catbox API calls.
  if (!LEGACY_FILE.test(file)) return new NextResponse("Not found", { status: 404 });
  try {
    const data = await readFile(path.join(process.cwd(), "data", "uploads", file));
    return new NextResponse(new Uint8Array(data), { headers: { "Content-Type": MIME[file.split(".").pop()!.toLowerCase()], "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" } });
  } catch { return new NextResponse("Not found", { status: 404 }); }
}
