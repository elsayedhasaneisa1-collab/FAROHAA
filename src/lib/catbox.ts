import { createHash } from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { commercialLibraries, gifts, mediaAssets, type MediaPurpose } from "@/db/schema";
import type { GiftConfig } from "@/lib/templates";

// =============================================================================
// Unified Server-Side Catbox Image Hosting & Deduplication Service
// =============================================================================
// - Strictly server-only (CATBOX_USERHASH is never sent to the browser or logs).
// - Validates MIME type, binary magic bytes, and Catbox size limits.
// - Deduplicates identical images via SHA-256 hash in public.media_assets and
//   an in-process in-flight Map so identical images are never re-uploaded.
// =============================================================================

const DEFAULT_API_URL = "https://catbox.moe/user/api.php";
const DEFAULT_CDN_ORIGIN = "https://files.catbox.moe";
const CATBOX_GIF_MAX_BYTES = 20 * 1024 * 1024; // Catbox ToS/FAQ hard limit for GIFs
const CATBOX_HARD_MAX_BYTES = 50 * 1024 * 1024; // Safety cap below Catbox's 200 MB limit
const DEFAULT_MAX_MB = 10;
const DEFAULT_TIMEOUT_MS = 25_000;
const DEFAULT_RATE_MAX = 25;
const DEFAULT_RATE_WINDOW_MS = 5 * 60 * 1000;
const USER_AGENT = "FAROHAA/1.0 (Digital Gift Platform)";

const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);
const ALLOWED_PURPOSES = new Set<MediaPurpose>([
  "gift_photo",
  "memory_photo",
  "customization_photo",
  "template_cover",
  "library_asset",
  "avatar",
]);
const SAFE_FILE_KEY_RE = /^[A-Za-z0-9_-]{3,40}\.(?:jpg|jpeg|png|webp|gif|avif)$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class CatboxUploadError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "CatboxUploadError";
    this.status = status;
    this.code = code;
  }
}

export type ValidatedImage = {
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/avif";
  ext: "jpg" | "png" | "webp" | "gif" | "avif";
  sizeBytes: number;
  sha256Hash: string;
  originalName: string;
};

export type CatboxUploadResult = {
  url: string;
  fileKey: string;
  provider: "catbox";
};

export type RecordedUploadResult = {
  id: string;
  url: string;
  fileKey: string;
  provider: "catbox" | "external" | "legacy_local";
  mimeType: string;
  sizeBytes: number;
  purpose: MediaPurpose;
  deduplicated: boolean;
};

const inFlightUploads = new Map<string, Promise<CatboxUploadResult>>();
const rateBuckets = new Map<string, number[]>();

function getApiUrl(): string {
  const custom = process.env.CATBOX_API_URL?.trim();
  if (!custom) return DEFAULT_API_URL;
  try {
    const parsed = new URL(custom);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
  } catch {
    // Ignore malformed override and use default official endpoint.
  }
  return DEFAULT_API_URL;
}

function getCdnOrigin(): string {
  const custom = process.env.CATBOX_CDN_ORIGIN?.trim();
  if (!custom) return DEFAULT_CDN_ORIGIN;
  try {
    const parsed = new URL(custom);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.origin;
  } catch {
    // Fall back to official Catbox CDN origin.
  }
  return DEFAULT_CDN_ORIGIN;
}

function getUserHash(): string | null {
  const hash = process.env.CATBOX_USERHASH?.trim() ?? "";
  if (!hash) return null;
  // Catbox userhashes are alphanumeric tokens (~25 chars).
  return /^[A-Za-z0-9_-]{8,64}$/.test(hash) ? hash : null;
}

function getMaxImageBytes(mimeType: string): number {
  const envMb = Number(process.env.CATBOX_MAX_IMAGE_MB);
  const configured = Number.isFinite(envMb) && envMb > 0 ? Math.round(envMb * 1024 * 1024) : DEFAULT_MAX_MB * 1024 * 1024;
  const capped = Math.min(configured, CATBOX_HARD_MAX_BYTES);
  return mimeType === "image/gif" ? Math.min(capped, CATBOX_GIF_MAX_BYTES) : capped;
}

function getTimeoutMs(): number {
  const envMs = Number(process.env.CATBOX_TIMEOUT_MS);
  if (Number.isFinite(envMs) && envMs >= 3000 && envMs <= 120_000) return Math.round(envMs);
  return DEFAULT_TIMEOUT_MS;
}

function sanitizeOriginalName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? "";
  return base.replace(/[^\p{L}\p{N}._-]/gu, "_").slice(0, 120);
}

/** Inspects actual binary signature (magic bytes) so non-image files are strictly rejected. */
export function detectImageSignature(
  buffer: Buffer,
): { mimeType: ValidatedImage["mimeType"]; ext: ValidatedImage["ext"] } | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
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

  // GIF: GIF87a / GIF89a
  const gifHead = buffer.subarray(0, 6).toString("ascii");
  if (gifHead === "GIF87a" || gifHead === "GIF89a") {
    return { mimeType: "image/gif", ext: "gif" };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mimeType: "image/webp", ext: "webp" };
  }

  // AVIF: ISO BMFF box with ftyp + avif/avis/mif1/msf1
  const boxType = buffer.subarray(4, 8).toString("ascii");
  const brand = buffer.subarray(8, 12).toString("ascii");
  if (boxType === "ftyp" && (brand === "avif" || brand === "avis" || brand === "mif1" || brand === "msf1")) {
    return { mimeType: "image/avif", ext: "avif" };
  }

  return null;
}

export function computeSha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export function normalizeMediaPurpose(value: unknown): MediaPurpose {
  if (typeof value === "string" && ALLOWED_PURPOSES.has(value as MediaPurpose)) {
    return value as MediaPurpose;
  }
  return "gift_photo";
}

export function validateImageBuffer(buffer: Buffer, declaredMime: string, originalName: string): ValidatedImage {
  if (buffer.length === 0) {
    throw new CatboxUploadError("ملف الصورة فارغ.", 400, "EMPTY_FILE");
  }

  const normalizedMime = declaredMime === "image/jpg" ? "image/jpeg" : declaredMime.toLowerCase().trim();
  if (normalizedMime && !ALLOWED_MIMES.has(normalizedMime)) {
    throw new CatboxUploadError("صيغة الملف غير مدعومة. الصيغ المسموحة: JPG, PNG, WebP, GIF, AVIF.", 415, "UNSUPPORTED_TYPE");
  }

  const detected = detectImageSignature(buffer);
  if (!detected) {
    throw new CatboxUploadError("محتوى الملف ليس صورة صالحة. يرجى رفع صورة JPG أو PNG أو WebP أو GIF أو AVIF.", 415, "INVALID_SIGNATURE");
  }

  const maxBytes = getMaxImageBytes(detected.mimeType);
  if (buffer.length > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new CatboxUploadError(`حجم الصورة يتجاوز الحد المسموح (${maxMb} ميجابايت).`, 413, "FILE_TOO_LARGE");
  }

  return {
    mimeType: detected.mimeType,
    ext: detected.ext,
    sizeBytes: buffer.length,
    sha256Hash: computeSha256(buffer),
    originalName: sanitizeOriginalName(originalName),
  };
}

function checkUserRateLimit(userId: string): void {
  const maxEnv = Number(process.env.CATBOX_RATE_LIMIT_MAX);
  const windowEnv = Number(process.env.CATBOX_RATE_LIMIT_WINDOW_MS);
  const maxRequests = Number.isInteger(maxEnv) && maxEnv > 0 ? maxEnv : DEFAULT_RATE_MAX;
  const windowMs = Number.isInteger(windowEnv) && windowEnv >= 10_000 ? windowEnv : DEFAULT_RATE_WINDOW_MS;

  const now = Date.now();
  const existing = rateBuckets.get(userId) ?? [];
  const active = existing.filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    rateBuckets.set(userId, active);
    throw new CatboxUploadError("تجاوزت الحد المؤقت لرفع الصور. حاول مرة أخرى بعد بضع دقائق.", 429, "RATE_LIMITED");
  }
  active.push(now);
  rateBuckets.set(userId, active);

  // Prevent unbounded memory growth from stale buckets.
  if (rateBuckets.size > 1000) {
    for (const [key, timestamps] of rateBuckets) {
      if (timestamps.every((ts) => now - ts >= windowMs)) rateBuckets.delete(key);
    }
  }
}

export function extractCatboxFileKey(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    const cdnOrigin = getCdnOrigin();
    if (parsed.origin !== cdnOrigin) return null;
    const key = parsed.pathname.replace(/^\/+/, "");
    return SAFE_FILE_KEY_RE.test(key) ? key : null;
  } catch {
    return null;
  }
}

export function isCatboxUrl(url: string): boolean {
  return extractCatboxFileKey(url) !== null;
}

function parseCatboxResponseUrl(rawBody: string): CatboxUploadResult {
  const trimmed = rawBody.trim();
  const fileKey = extractCatboxFileKey(trimmed);
  if (fileKey) {
    return {
      url: `${getCdnOrigin()}/${fileKey}`,
      fileKey,
      provider: "catbox",
    };
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes("invalid uploader")) {
    throw new CatboxUploadError(
      "رفضت خدمة Catbox الرفع المجهول من هذا الخادم (Invalid uploader). اضبط CATBOX_USERHASH أو تحقق من شبكة الخادم.",
      502,
      "CATBOX_UPLOADER_REJECTED",
    );
  }
  if (lower.includes("userhash")) {
    throw new CatboxUploadError("تعذر المصادقة مع خدمة رفع الصور (Catbox). تحقق من إعدادات الخادم.", 502, "CATBOX_AUTH_ERROR");
  }
  if (lower.includes("too large") || lower.includes("size")) {
    throw new CatboxUploadError("الصورة أكبر من الحد المسموح به في خدمة الاستضافة.", 413, "CATBOX_FILE_TOO_LARGE");
  }
  if (lower.includes("disallowed") || lower.includes("blocked") || lower.includes("banned")) {
    throw new CatboxUploadError("تم رفض ملف الصورة من قِبل خدمة الاستضافة.", 422, "CATBOX_REJECTED");
  }

  throw new CatboxUploadError("استجابة غير متوقعة من خدمة رفع الصور. حاول مرة أخرى لاحقاً.", 502, "CATBOX_BAD_RESPONSE");
}

function isTransientError(error: unknown): boolean {
  if (error instanceof CatboxUploadError) {
    return error.status === 502 || error.status === 503 || error.status === 504;
  }
  return true;
}

/** Uploads a validated image buffer directly to Catbox API (with one retry on transient errors). */
export async function uploadImageToCatbox(
  buffer: Buffer,
  validated: ValidatedImage,
): Promise<CatboxUploadResult> {
  const apiUrl = getApiUrl();
  const userHash = getUserHash();
  const timeoutMs = getTimeoutMs();
  const safeFilename = `${validated.sha256Hash.slice(0, 16)}.${validated.ext}`;

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, 600));
    }

    const form = new FormData();
    form.append("reqtype", "fileupload");
    if (userHash) {
      form.append("userhash", userHash);
    }
    const blob = new Blob([new Uint8Array(buffer)], { type: validated.mimeType });
    form.append("fileToUpload", blob, safeFilename);

    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "User-Agent": USER_AGENT },
        body: form,
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });

      const bodyText = await response.text();

      if (response.status === 412 || bodyText.toLowerCase().includes("invalid uploader")) {
        throw new CatboxUploadError(
          "رفضت خدمة Catbox الرفع المجهول من هذا الخادم (Invalid uploader). اضبط CATBOX_USERHASH أو تحقق من شبكة الخادم.",
          502,
          "CATBOX_UPLOADER_REJECTED",
        );
      }
      if (response.status === 429) {
        throw new CatboxUploadError("خدمة رفع الصور مشغولة حالياً. يرجى المحاولة بعد قليل.", 429, "CATBOX_RATE_LIMITED");
      }
      if (response.status === 413) {
        throw new CatboxUploadError("الصورة أكبر من الحد المسموح به في خدمة الاستضافة.", 413, "CATBOX_FILE_TOO_LARGE");
      }
      if (response.status >= 500) {
        throw new CatboxUploadError("خدمة رفع الصور غير متاحة مؤقتاً. حاول مرة أخرى.", 502, "CATBOX_SERVER_ERROR");
      }
      if (!response.ok) {
        throw new CatboxUploadError("تعذر رفع الصورة إلى خدمة الاستضافة.", 502, "CATBOX_HTTP_ERROR");
      }

      return parseCatboxResponseUrl(bodyText);
    } catch (error) {
      if (error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError")) {
        lastError = new CatboxUploadError("انتهت مهلة الاتصال بخدمة رفع الصور. تأكد من الاتصال وحاول مرة أخرى.", 504, "CATBOX_TIMEOUT");
      } else if (error instanceof CatboxUploadError) {
        if (
          !isTransientError(error) ||
          error.code === "CATBOX_AUTH_ERROR" ||
          error.code === "CATBOX_BAD_RESPONSE" ||
          error.code === "CATBOX_UPLOADER_REJECTED"
        ) {
          throw error;
        }
        lastError = error;
      } else {
        lastError = new CatboxUploadError("تعذر الاتصال بخدمة رفع الصور حالياً. حاول مرة أخرى لاحقاً.", 502, "CATBOX_NETWORK_ERROR");
      }
    }
  }

  throw lastError instanceof CatboxUploadError
    ? lastError
    : new CatboxUploadError("فشل رفع الصورة إلى Catbox.", 502, "CATBOX_FAILED");
}

/**
 * Deletes files from Catbox when CATBOX_USERHASH is configured.
 * Anonymous uploads cannot be deleted via Catbox API by design.
 */
export async function deleteImagesFromCatbox(fileKeys: string[]): Promise<{ deleted: boolean; reason?: string }> {
  const userHash = getUserHash();
  if (!userHash) return { deleted: false, reason: "no_userhash" };

  const cleanKeys = [...new Set(fileKeys.map((k) => k.trim()).filter((k) => SAFE_FILE_KEY_RE.test(k)))];
  if (cleanKeys.length === 0) return { deleted: false, reason: "no_valid_keys" };

  const form = new FormData();
  form.append("reqtype", "deletefiles");
  form.append("userhash", userHash);
  form.append("files", cleanKeys.join(" "));

  try {
    const response = await fetch(getApiUrl(), {
      method: "POST",
      headers: { "User-Agent": USER_AGENT },
      body: form,
      signal: AbortSignal.timeout(getTimeoutMs()),
      cache: "no-store",
    });
    return { deleted: response.ok };
  } catch {
    return { deleted: false, reason: "network_error" };
  }
}

/**
 * Unified upload pipeline: validates image, checks ownership of optional targets,
 * deduplicates by SHA-256 hash, uploads to Catbox only when needed, and persists
 * the resulting URL in PostgreSQL/Supabase (public.media_assets).
 */
export async function uploadAndRecordImage(params: {
  userId: string;
  file: File;
  purpose?: unknown;
  giftId?: string | null;
  libraryId?: string | null;
}): Promise<RecordedUploadResult> {
  const purpose = normalizeMediaPurpose(params.purpose);
  const giftId = params.giftId?.trim() || null;
  const libraryId = params.libraryId?.trim() || null;

  // Verify ownership of optional linked gift / commercial library before uploading.
  if (giftId) {
    if (!UUID_RE.test(giftId)) {
      throw new CatboxUploadError("معرّف الهدية غير صالح.", 400, "INVALID_GIFT_ID");
    }
    const [ownedGift] = await db
      .select({ id: gifts.id })
      .from(gifts)
      .where(and(eq(gifts.id, giftId), eq(gifts.userId, params.userId)))
      .limit(1);
    if (!ownedGift) {
      throw new CatboxUploadError("لا تملك صلاحية إضافة صورة لهذه الهدية.", 403, "FORBIDDEN_GIFT");
    }
  }

  if (libraryId) {
    if (!UUID_RE.test(libraryId)) {
      throw new CatboxUploadError("معرّف المكتبة غير صالح.", 400, "INVALID_LIBRARY_ID");
    }
    const [ownedLibrary] = await db
      .select({ id: commercialLibraries.id })
      .from(commercialLibraries)
      .where(and(eq(commercialLibraries.id, libraryId), eq(commercialLibraries.ownerId, params.userId)))
      .limit(1);
    if (!ownedLibrary) {
      throw new CatboxUploadError("لا تملك صلاحية إضافة صورة لهذه المكتبة.", 403, "FORBIDDEN_LIBRARY");
    }
  }

  const maxPreCheck = getMaxImageBytes(params.file.type || "image/jpeg");
  if (params.file.size > maxPreCheck) {
    const maxMb = Math.round(maxPreCheck / (1024 * 1024));
    throw new CatboxUploadError(`حجم الصورة يتجاوز الحد المسموح (${maxMb} ميجابايت).`, 413, "FILE_TOO_LARGE");
  }

  const buffer = Buffer.from(await params.file.arrayBuffer());
  const validated = validateImageBuffer(buffer, params.file.type, params.file.name);

  // 1) Fast deduplication: reuse the user's own existing record for identical bytes.
  const [existingOwn] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.userId, params.userId), eq(mediaAssets.sha256Hash, validated.sha256Hash)))
    .limit(1);

  if (existingOwn && existingOwn.status === "active") {
    return {
      id: existingOwn.id,
      url: existingOwn.url,
      fileKey: existingOwn.providerFileKey,
      provider: existingOwn.provider,
      mimeType: existingOwn.mimeType,
      sizeBytes: existingOwn.sizeBytes,
      purpose: existingOwn.purpose,
      deduplicated: true,
    };
  }

  // 2) Cross-upload deduplication: avoid re-uploading identical bytes already hosted on Catbox,
  // while still storing a separate user-owned row in media_assets (never leaking other users' rows).
  const [existingHosted] = await db
    .select({ url: mediaAssets.url, providerFileKey: mediaAssets.providerFileKey })
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.sha256Hash, validated.sha256Hash),
        eq(mediaAssets.provider, "catbox"),
        eq(mediaAssets.status, "active"),
      ),
    )
    .limit(1);

  let uploadResult: CatboxUploadResult;
  let deduplicated = false;

  if (existingHosted && isCatboxUrl(existingHosted.url)) {
    uploadResult = {
      url: existingHosted.url,
      fileKey: existingHosted.providerFileKey || extractCatboxFileKey(existingHosted.url) || "",
      provider: "catbox",
    };
    deduplicated = true;
  } else {
    // Only apply outbound Catbox rate limit when actually initiating a new remote upload.
    checkUserRateLimit(params.userId);

    const existingPromise = inFlightUploads.get(validated.sha256Hash);
    if (existingPromise) {
      uploadResult = await existingPromise;
      deduplicated = true;
    } else {
      const promise = uploadImageToCatbox(buffer, validated);
      inFlightUploads.set(validated.sha256Hash, promise);
      try {
        uploadResult = await promise;
      } finally {
        inFlightUploads.delete(validated.sha256Hash);
      }
    }
  }

  // 3) Persist (or reactivate previously soft-deleted row) in public.media_assets.
  if (existingOwn && existingOwn.status === "deleted") {
    const [reactivated] = await db
      .update(mediaAssets)
      .set({
        url: uploadResult.url,
        provider: "catbox",
        providerFileKey: uploadResult.fileKey,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        originalName: validated.originalName,
        purpose,
        giftId: giftId ?? existingOwn.giftId,
        libraryId: libraryId ?? existingOwn.libraryId,
        status: "active",
      })
      .where(and(eq(mediaAssets.id, existingOwn.id), eq(mediaAssets.userId, params.userId)))
      .returning();

    return {
      id: reactivated.id,
      url: reactivated.url,
      fileKey: reactivated.providerFileKey,
      provider: reactivated.provider,
      mimeType: reactivated.mimeType,
      sizeBytes: reactivated.sizeBytes,
      purpose: reactivated.purpose,
      deduplicated,
    };
  }

  const inserted = await db
    .insert(mediaAssets)
    .values({
      userId: params.userId,
      giftId,
      libraryId,
      provider: "catbox",
      providerFileKey: uploadResult.fileKey,
      url: uploadResult.url,
      sha256Hash: validated.sha256Hash,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      originalName: validated.originalName,
      purpose,
      status: "active",
    })
    .onConflictDoNothing({ target: [mediaAssets.userId, mediaAssets.sha256Hash] })
    .returning();

  const row =
    inserted[0] ??
    (
      await db
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.userId, params.userId), eq(mediaAssets.sha256Hash, validated.sha256Hash)))
        .limit(1)
    )[0];

  if (!row) {
    throw new CatboxUploadError("تم رفع الصورة لكن تعذر حفظ رابطها في قاعدة البيانات.", 500, "DB_SAVE_FAILED");
  }

  return {
    id: row.id,
    url: row.url,
    fileKey: row.providerFileKey,
    provider: row.provider,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    purpose: row.purpose,
    deduplicated: deduplicated || inserted.length === 0,
  };
}

/**
 * Soft-deletes a user-owned media_assets record and deletes the underlying Catbox
 * file only if CATBOX_USERHASH is configured and no other active row references it.
 */
export async function deleteUserMediaAsset(userId: string, assetId: string): Promise<{ ok: boolean; remoteDeleted: boolean }> {
  if (!UUID_RE.test(assetId)) return { ok: false, remoteDeleted: false };

  const [deleted] = await db
    .update(mediaAssets)
    .set({ status: "deleted" })
    .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.userId, userId), eq(mediaAssets.status, "active")))
    .returning({ id: mediaAssets.id, provider: mediaAssets.provider, providerFileKey: mediaAssets.providerFileKey });

  if (!deleted) return { ok: false, remoteDeleted: false };

  let remoteDeleted = false;
  if (deleted.provider === "catbox" && deleted.providerFileKey) {
    const [refs] = await db
      .select({ total: count() })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.providerFileKey, deleted.providerFileKey), eq(mediaAssets.status, "active")));
    if ((refs?.total ?? 0) === 0) {
      const res = await deleteImagesFromCatbox([deleted.providerFileKey]);
      remoteDeleted = res.deleted;
    }
  }

  return { ok: true, remoteDeleted };
}

/** Collects all image URLs referenced inside a gift's customization config. */
export function extractMediaUrlsFromConfig(config: GiftConfig | null | undefined): string[] {
  if (!config) return [];
  const urls = new Set<string>();
  if (config.photoUrl) urls.add(config.photoUrl);
  if (Array.isArray(config.photos)) {
    for (const photo of config.photos) {
      if (photo?.url) urls.add(photo.url);
    }
  }
  if (Array.isArray(config.memories)) {
    for (const memory of config.memories) {
      if (memory?.photo) urls.add(memory.photo);
    }
  }
  return [...urls];
}
