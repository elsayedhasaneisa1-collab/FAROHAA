import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILE_RE = /^[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp|gif|avif)$/i;
const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

// Serves runtime-uploaded gift images from the local data/uploads directory.
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!file || file.includes("..") || !FILE_RE.test(file)) {
    return new NextResponse("Bad file", { status: 400 });
  }
  try {
    const buf = await readFile(path.join(process.cwd(), "data", "uploads", file));
    const ext = file.split(".").pop()?.toLowerCase() ?? "png";
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "content-type": CONTENT_TYPES[ext] ?? "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
