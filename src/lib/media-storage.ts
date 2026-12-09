// Unified image upload service (server-only).
// Primary provider: Catbox (https://catbox.moe/user/api.php). Local storage stays
// available as an explicit provider or as an opt-in fallback when Catbox is unreachable.

import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

const CATBOX_MAX_BYTES = 200 * 1024 * 1024; // Catbox's documented per-file limit
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;
const configuredMax = Number(process.env.IMAGE_MAX_BYTES ?? DEFAULT_MAX_BYTES);
export const MAX_IMAGE_BYTES = Math.min(
  CATBOX_MAX_BYTES,
  Number.isFinite(configuredMax) && configuredMax > 0 ? configuredMax : DEFAULT_MAX_BYTES,
);

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export type ImageProvider = "catbox" | "local";
export type ImageInput = { buffer: ArrayBuffer; filename: string; mime: AllowedImageType };

export class MediaUploadError extends Error {
  readonly status: number;

  constructor(message: string, status: number = 502) {
    super(message);
    this.name = "MediaUploadError";
    this.status = status;
  }
}

export function getImageProvider(): ImageProvider {
  return (process.env.IMAGE_UPLOAD_PROVIDER ?? "catbox").trim().toLowerCase() === "local" ? "local" : "catbox";
}

export function shouldFallbackToLocal(): boolean {
  return process.env.IMAGE_UPLOAD_FALLBACK_LOCAL === "true";
}

/** Content hash used to avoid uploading the same image twice. */
export function sha256Hex(buffer: ArrayBuffer): string {
  return createHash("sha256").update(new Uint8Array(buffer)).digest("hex");
}

export async function uploadToCatbox(input: ImageInput): Promise<string> {
  const endpoint = process.env.CATBOX_API_URL?.trim() || "https://catbox.moe/user/api.php";
  const userhash = process.env.CATBOX_USERHASH?.trim();

  const form = new FormData();
  form.set("reqtype", "fileupload");
  if (userhash) form.set("userhash", userhash);
  form.set("fileToUpload", new Blob([input.buffer], { type: input.mime }), input.filename);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      body: form,
      signal: controller.signal,
      headers: { "User-Agent": "FAROHAA-ImageUpload/1.0" },
    });
  } catch {
    throw new MediaUploadError("تعذّر الاتصال بخدمة الصور. جرّب تاني بعد شوية.", 503);
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 429) {
    throw new MediaUploadError("خدمة الصور مشغولة دلوقتي. استنى شوية وجرّب تاني.", 429);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    if (/invalid uploader/i.test(detail)) {
      // Catbox answers anonymous uploads from many cloud networks with 412 "Invalid uploader".
      throw new MediaUploadError(
        "Catbox رفض الرفع (Invalid uploader). أضف مفتاح حسابك في CATBOX_USERHASH أو فعّل IMAGE_UPLOAD_FALLBACK_LOCAL.",
        502,
      );
    }
    throw new MediaUploadError("خدمة الصور رفضت الطلب. جرّب صورة تانية.", 502);
  }

  const text = (await response.text()).trim();
  if (!/^https:\/\/files\.catbox\.moe\/[A-Za-z0-9._-]+$/.test(text)) {
    throw new MediaUploadError("رد غير متوقع من خدمة الصور.", 502);
  }
  return text;
}

export async function storeLocally(input: ImageInput): Promise<string> {
  const ext = EXT_BY_TYPE[input.mime] ?? "jpg";
  const filename = `${randomUUID().replace(/-/g, "").slice(0, 20)}.${ext}`;
  const dir = path.join(process.cwd(), "data", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), new Uint8Array(input.buffer));
  return `/api/media/${filename}`;
}
