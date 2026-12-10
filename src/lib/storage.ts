import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { commercialLibraries, gifts, mediaAssets, type MediaPurpose } from "@/db/schema";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ImageValidationError, compressImage, validateImageBuffer } from "@/lib/image-validate";

// =============================================================================
// Unified FAROHAA image storage.
// Primary: Supabase Storage bucket (server-side via service role).
// Fallback: local data/uploads served by /api/media/[file] when Supabase keys
// are not configured (local dev / sandbox). Catbox is intentionally removed.
// =============================================================================

// Private buckets (signed URLs only):
//  * farha-media : product images + product design files (compressed to WebP)
//  * farha-pied  : manual payment proofs (admin-only)
export const MEDIA_BUCKET = process.env.SUPABASE_MEDIA_BUCKET?.trim() || "farha-media";
export const PROOFS_BUCKET = process.env.SUPABASE_PROOFS_BUCKET?.trim() || "farha-pied";
export const STORAGE_BUCKET = MEDIA_BUCKET;

export function bucketForPurpose(purpose: MediaPurpose): string {
  return purpose === "payment_proof" ? PROOFS_BUCKET : MEDIA_BUCKET;
}

/** True when the purpose is paid content that must never be served directly. */
export function isPrivatePaidPurpose(purpose: MediaPurpose): boolean {
  return purpose === "design_file" || purpose === "payment_proof";
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RecordedUploadResult = {
  id: string;
  url: string;
  fileKey: string;
  provider: "supabase" | "legacy_local";
  mimeType: string;
  sizeBytes: number;
  purpose: MediaPurpose;
  deduplicated: boolean;
};

const bucketReady = new Map<string, Promise<boolean>>();

async function ensureBucket(bucket: string): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  if (!bucketReady.has(bucket)) {
    bucketReady.set(bucket, (async () => {
      try {
        // Always private: clients only ever receive short-lived signed URLs.
        const { error } = await admin.storage.createBucket(bucket, {
          public: false,
          fileSizeLimit: bucket === PROOFS_BUCKET ? 5 * 1024 * 1024 : 10 * 1024 * 1024,
          allowedMimeTypes: bucket === PROOFS_BUCKET
            ? ["image/jpeg", "image/png", "image/webp"]
            : ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "application/pdf"],
        });
        if (error && !/already exists|duplicate/i.test(error.message)) {
          const { data: buckets } = await admin.storage.listBuckets();
          return Boolean(buckets?.some((item) => item.name === bucket));
        }
        return true;
      } catch {
        return false;
      }
    })());
  }
  return bucketReady.get(bucket) as Promise<boolean>;
}

/** Validates a "bucket/object/path" storage key against traversal and unexpected buckets. */
export function parseSafeStorageKey(raw: string): { bucket: string; key: string; fullKey: string } | null {
  const trimmed = (raw || "").trim();
  if (!trimmed || trimmed.length > 600 || trimmed.includes("..") || trimmed.includes("\\") || trimmed.includes("\0")) {
    return null;
  }
  const [bucket, ...rest] = trimmed.split("/");
  const key = rest.join("/");
  if (!bucket || !key || key.startsWith("/") || key.includes("//")) return null;
  if (bucket !== MEDIA_BUCKET && bucket !== PROOFS_BUCKET) return null;
  if (!/^[A-Za-z0-9._/-]+$/.test(key)) return null;
  return { bucket, key, fullKey: `${bucket}/${key}` };
}

/**
 * Extracts a "bucket/path" storage key from either a raw key ("farha-media/private/...")
 * or a proxy URL ("/api/media/file?key=farha-media%2Fprivate%2F...").
 */
export function extractStorageKey(urlOrKey: string): string | null {
  const raw = (urlOrKey || "").trim();
  if (!raw) return null;
  if (raw.startsWith("/api/media/file?")) {
    try {
      const parsed = new URL(raw, "http://localhost");
      const keyParam = parsed.searchParams.get("key") ?? "";
      return parseSafeStorageKey(keyParam)?.fullKey ?? null;
    } catch {
      return null;
    }
  }
  if (!raw.startsWith("/") && !/^https?:\/\//i.test(raw)) {
    return parseSafeStorageKey(raw)?.fullKey ?? null;
  }
  return null;
}

/** Signed URL for a private object (default 60s). Server-only. */
export async function createSignedStorageUrl(fileKey: string, ttlSeconds = 60): Promise<string | null> {
  const parsed = parseSafeStorageKey(fileKey);
  if (!parsed) return null;
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.storage
    .from(parsed.bucket)
    .createSignedUrl(parsed.key, Math.min(Math.max(ttlSeconds, 10), 3600));
  return error || !data ? null : data.signedUrl;
}

function normalizePurpose(value: unknown): MediaPurpose {
  const allowed: MediaPurpose[] = [
    "gift_photo",
    "memory_photo",
    "customization_photo",
    "template_cover",
    "library_asset",
    "avatar",
    "product_image",
    "design_file",
    "payment_proof",
  ];
  return typeof value === "string" && (allowed as string[]).includes(value) ? (value as MediaPurpose) : "gift_photo";
}

async function verifyTargets(userId: string, giftId: string | null, libraryId: string | null) {
  if (giftId) {
    if (!UUID_RE.test(giftId)) throw new ImageValidationError("معرّف الهدية غير صالح.", 400, "INVALID_GIFT_ID");
    const [ownedGift] = await db
      .select({ id: gifts.id })
      .from(gifts)
      .where(and(eq(gifts.id, giftId), eq(gifts.userId, userId)))
      .limit(1);
    if (!ownedGift) throw new ImageValidationError("لا تملك صلاحية إضافة صورة لهذه الهدية.", 403, "FORBIDDEN_GIFT");
  }

  if (libraryId) {
    if (!UUID_RE.test(libraryId)) throw new ImageValidationError("معرّف المكتبة غير صالح.", 400, "INVALID_LIBRARY_ID");
    const [ownedLibrary] = await db
      .select({ id: commercialLibraries.id })
      .from(commercialLibraries)
      .where(and(eq(commercialLibraries.id, libraryId), eq(commercialLibraries.ownerId, userId)))
      .limit(1);
    if (!ownedLibrary) throw new ImageValidationError("لا تملك صلاحية إضافة صورة لهذه المكتبة.", 403, "FORBIDDEN_LIBRARY");
  }
}

async function persistLocal(buffer: Buffer, ext: string, hash: string): Promise<{ url: string; key: string }> {
  const filename = `${hash.slice(0, 24)}.${ext}`;
  const dir = path.join(process.cwd(), "data", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), buffer);
  return { url: `/api/media/${filename}`, key: filename };
}

async function persistSupabase(buffer: Buffer, ext: string, hash: string, userId: string, purpose: MediaPurpose): Promise<{ url: string; key: string } | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const bucket = bucketForPurpose(purpose);
  const ready = await ensureBucket(bucket);
  if (!ready) return null;

  // Random object key; paid content is namespaced so direct access is denied.
  const prefix = isPrivatePaidPurpose(purpose) ? "private/" : "public/";
  const fileName = `${randomUUID().replaceAll("-", "")}.${ext}`;
  const key = `${prefix}${userId}/${new Date().getFullYear()}/${String(new Date().getMonth() + 1).padStart(2, "0")}/${fileName}`;
  const { error } = await admin.storage
    .from(bucket)
    .upload(key, new Uint8Array(buffer), { contentType: `image/${ext === "jpg" ? "jpeg" : ext}`, upsert: false, cacheControl: "31536000" });

  if (error && !/already exists|duplicate/i.test(error.message)) {
    // Bucket/policy issue: let the caller fall back to local storage.
    return null;
  }

  void hash;
  // Never store a public URL. The app proxies private objects through an
  // authenticated route that mints short-lived signed URLs.
  return { url: `/api/media/file?key=${encodeURIComponent(`${bucket}/${key}`)}`, key: `${bucket}/${key}` };
}

/**
 * Validates, compresses, deduplicates (SHA-256), stores and records one image.
 * Deduplication is scoped to the uploading user via public.media_assets.
 */
export async function uploadAndRecordImage(params: {
  userId: string;
  file: File;
  purpose?: unknown;
  giftId?: string | null;
  libraryId?: string | null;
}): Promise<RecordedUploadResult> {
  const purpose = normalizePurpose(params.purpose);
  const giftId = params.giftId?.trim() || null;
  const libraryId = params.libraryId?.trim() || null;

  await verifyTargets(params.userId, giftId, libraryId);

  const originalBuffer = Buffer.from(await params.file.arrayBuffer());
  const validated = validateImageBuffer(originalBuffer, params.file.type, params.file.name);
  const compressed = await compressImage(originalBuffer, validated);

  // Reuse the user's existing active asset for identical bytes AND same purpose
  // (so a public preview image never collides with a private paid design file or proof).
  const [existing] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.userId, params.userId), eq(mediaAssets.sha256Hash, compressed.sha256Hash), eq(mediaAssets.purpose, purpose)))
    .limit(1);

  if (existing && existing.status === "active") {
    return {
      id: existing.id,
      url: existing.url,
      fileKey: existing.providerFileKey,
      provider: existing.provider === "supabase" ? "supabase" : "legacy_local",
      mimeType: existing.mimeType,
      sizeBytes: existing.sizeBytes,
      purpose: existing.purpose,
      deduplicated: true,
    };
  }

  let stored: { url: string; key: string; provider: "supabase" | "legacy_local" };
  const remote = await persistSupabase(compressed.buffer, compressed.ext, compressed.sha256Hash, params.userId, purpose);
  if (remote) {
    stored = { ...remote, provider: "supabase" };
  } else {
    const local = await persistLocal(compressed.buffer, compressed.ext, compressed.sha256Hash);
    stored = { ...local, provider: "legacy_local" };
  }

  const rowValues = {
    userId: params.userId,
    giftId,
    libraryId,
    provider: stored.provider,
    providerFileKey: stored.key,
    url: stored.url,
    sha256Hash: compressed.sha256Hash,
    mimeType: compressed.mimeType,
    sizeBytes: compressed.sizeBytes,
    originalName: validated.originalName,
    purpose,
    status: "active" as const,
  };

  if (existing && existing.status === "deleted") {
    const [reactivated] = await db
      .update(mediaAssets)
      .set(rowValues)
      .where(and(eq(mediaAssets.id, existing.id), eq(mediaAssets.userId, params.userId)))
      .returning();
    if (reactivated) {
      return {
        id: reactivated.id,
        url: reactivated.url,
        fileKey: reactivated.providerFileKey,
        provider: reactivated.provider === "supabase" ? "supabase" : "legacy_local",
        mimeType: reactivated.mimeType,
        sizeBytes: reactivated.sizeBytes,
        purpose: reactivated.purpose,
        deduplicated: false,
      };
    }
  }

  const inserted = await db.insert(mediaAssets).values(rowValues).onConflictDoNothing().returning();
  const row =
    inserted[0] ??
    (await db
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.userId, params.userId), eq(mediaAssets.sha256Hash, compressed.sha256Hash), eq(mediaAssets.purpose, purpose)))
      .limit(1))[0] ??
    (await db
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.userId, params.userId), eq(mediaAssets.sha256Hash, compressed.sha256Hash)))
      .limit(1))[0];

  if (!row) throw new ImageValidationError("تم حفظ الصورة لكن تعذر تسجيلها في قاعدة البيانات.", 500, "DB_SAVE_FAILED");

  return {
    id: row.id,
    url: row.url,
    fileKey: row.providerFileKey,
    provider: row.provider === "supabase" ? "supabase" : "legacy_local",
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    purpose: row.purpose,
    deduplicated: inserted.length === 0,
  };
}

export async function deleteUserMediaAsset(userId: string, assetId: string): Promise<{ ok: boolean; remoteDeleted: boolean }> {
  if (!UUID_RE.test(assetId)) return { ok: false, remoteDeleted: false };

  const [asset] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.userId, userId), eq(mediaAssets.status, "active")))
    .limit(1);
  if (!asset) return { ok: false, remoteDeleted: false };

  await db.update(mediaAssets).set({ status: "deleted" }).where(eq(mediaAssets.id, asset.id));

  let remoteDeleted = false;
  try {
    if (asset.provider === "supabase" && asset.providerFileKey) {
      const admin = createSupabaseAdminClient();
      if (admin) {
        const parsed = parseSafeStorageKey(asset.providerFileKey);
        const removeFrom = parsed ? parsed.bucket : MEDIA_BUCKET;
        const removeKey = parsed ? parsed.key : asset.providerFileKey;
        const { error } = await admin.storage.from(removeFrom).remove([removeKey]);
        remoteDeleted = !error;
      }
    } else if (asset.providerFileKey && /^[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp|gif|avif)$/i.test(asset.providerFileKey)) {
      await unlink(path.join(process.cwd(), "data", "uploads", asset.providerFileKey)).catch(() => undefined);
      remoteDeleted = true;
    }
  } catch {
    remoteDeleted = false;
  }

  return { ok: true, remoteDeleted };
}
