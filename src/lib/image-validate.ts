import { createHash } from "node:crypto";
import sharp from "sharp";

// =============================================================================
// Server-side image validation + lightweight compression for FAROHAA uploads.
// No external image host dependency: output is ready for Supabase Storage/local.
// =============================================================================

export const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // request cap before compression
const MAX_GIF_BYTES = 20 * 1024 * 1024; // animated GIFs are kept as-is by policy
const MAX_EDGE_PX = 1600; // downscale oversized photos to save storage/bandwidth
const WEBP_QUALITY = 82;

export type ValidatedImage = {
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/avif";
  ext: "jpg" | "png" | "webp" | "gif" | "avif";
  sizeBytes: number;
  sha256Hash: string;
  originalName: string;
};

export type CompressedImage = {
  buffer: Buffer;
  mimeType: ValidatedImage["mimeType"];
  ext: ValidatedImage["ext"];
  sizeBytes: number;
  sha256Hash: string;
  compressed: boolean;
};

export class ImageValidationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "ImageValidationError";
    this.status = status;
    this.code = code;
  }
}

function sanitizeOriginalName(name: string): string {
  const base = (name || "image").split(/[/\\]/).pop() ?? "image";
  return base.replace(/[^\p{L}\p{N}._-]/gu, "_").slice(0, 120) || "image";
}

/** Inspects binary magic bytes so fake/non-image files are rejected regardless of declared MIME. */
export function detectImageSignature(
  buffer: Buffer,
): { mimeType: ValidatedImage["mimeType"]; ext: ValidatedImage["ext"] } | null {
  if (buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: "image/png", ext: "png" };
  }
  const gifHead = buffer.subarray(0, 6).toString("ascii");
  if (gifHead === "GIF87a" || gifHead === "GIF89a") {
    return { mimeType: "image/gif", ext: "gif" };
  }
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return { mimeType: "image/webp", ext: "webp" };
  }
  const boxType = buffer.subarray(4, 8).toString("ascii");
  const brand = buffer.subarray(8, 12).toString("ascii");
  if (boxType === "ftyp" && ["avif", "avis", "mif1", "msf1"].includes(brand)) {
    return { mimeType: "image/avif", ext: "avif" };
  }
  return null;
}

export function sha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export function validateImageBuffer(buffer: Buffer, declaredMime: string, originalName: string): ValidatedImage {
  if (buffer.length === 0) {
    throw new ImageValidationError("ملف الصورة فارغ.", 400, "EMPTY_FILE");
  }

  const normalizedMime = declaredMime === "image/jpg" ? "image/jpeg" : (declaredMime || "").toLowerCase().trim();
  if (normalizedMime && !ALLOWED_IMAGE_MIME.has(normalizedMime)) {
    throw new ImageValidationError("صيغة الملف غير مدعومة. المسموح: JPG, PNG, WebP, GIF, AVIF.", 415, "UNSUPPORTED_TYPE");
  }

  const detected = detectImageSignature(buffer);
  if (!detected) {
    throw new ImageValidationError("محتوى الملف ليس صورة صالحة.", 415, "INVALID_SIGNATURE");
  }

  const cap = detected.mimeType === "image/gif" ? MAX_GIF_BYTES : MAX_UPLOAD_BYTES;
  if (buffer.length > cap) {
    throw new ImageValidationError(
      detected.mimeType === "image/gif" ? "ملف GIF أكبر من 20 ميجابايت." : "حجم الصورة أكبر من 10 ميجابايت.",
      413,
      "FILE_TOO_LARGE",
    );
  }

  return {
    ...detected,
    sizeBytes: buffer.length,
    sha256Hash: sha256(buffer),
    originalName: sanitizeOriginalName(originalName),
  };
}

/**
 * Compresses/downscales raster photos with sharp to conserve storage and bandwidth.
 * Animated GIFs are preserved; output is WebP for ordinary photos (alpha preserved).
 */
export async function compressImage(buffer: Buffer, validated: ValidatedImage): Promise<CompressedImage> {
  if (validated.mimeType === "image/gif") {
    return {
      buffer,
      mimeType: validated.mimeType,
      ext: validated.ext,
      sizeBytes: buffer.length,
      sha256Hash: validated.sha256Hash,
      compressed: false,
    };
  }

  try {
    const pipeline = sharp(buffer, { failOn: "none" })
      .rotate()
      .resize({ width: MAX_EDGE_PX, height: MAX_EDGE_PX, fit: "inside", withoutEnlargement: true });

    const output = await pipeline.webp({ quality: WEBP_QUALITY, effort: 4 }).toBuffer();
    const meta = await sharp(output).metadata();
    const hash = sha256(output);

    return {
      buffer: output,
      mimeType: "image/webp",
      ext: "webp",
      sizeBytes: output.length,
      sha256Hash: hash,
      compressed: output.length < buffer.length,
    };
  } catch {
    // If sharp cannot process an unusual-but-valid image, store the original validated bytes.
    return {
      buffer,
      mimeType: validated.mimeType,
      ext: validated.ext,
      sizeBytes: buffer.length,
      sha256Hash: validated.sha256Hash,
      compressed: false,
    };
  }
}
