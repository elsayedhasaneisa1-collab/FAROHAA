// Server-only, resource-bounded Supabase Storage image pipeline.
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { commercialLibraries, gifts, mediaAssets, type MediaPurpose, type MediaAsset } from "@/db/schema";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ensureSupabaseMediaProvider } from "@/lib/media-compat";
import { ALLOWED_IMAGE_MIMES, IMAGE_MAX_EDGE, IMAGE_WEBP_QUALITY, MAX_SOURCE_IMAGE_BYTES, MAX_STORED_IMAGE_BYTES, MEDIA_PURPOSES } from "@/lib/media-config";
import type { GiftConfig } from "@/lib/templates";

sharp.cache({ memory: 16, files: 0, items: 16 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let bucketReady: Promise<string> | null = null;
let activeTransforms = 0;
const inFlight = new Map<string, Promise<UploadResult>>();
const attempts = new Map<string, { count: number; until: number }>();
const signedUrls = new Map<string, { url: string; until: number }>();

export class MediaUploadError extends Error {
  constructor(message: string, public status = 400, public code = "MEDIA_ERROR") {
    super(message); this.name = "MediaUploadError";
  }
}

export type UploadResult = {
  id: string; url: string; provider: "supabase"; mimeType: string;
  sizeBytes: number; purpose: MediaPurpose; deduplicated: boolean;
  originalBytes: number; savedBytes: number;
};

function positiveEnv(name: string, fallback: number, maximum: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.min(maximum, Math.floor(value)) : fallback;
}

export function getStorageBucketName(): string {
  const raw = (process.env.SUPABASE_STORAGE_BUCKET || "farohaa-gifts").trim();
  if (!/^[a-z0-9][a-z0-9_-]{2,62}$/.test(raw)) throw new MediaUploadError("اسم bucket الصور غير صالح في إعدادات الخادم.", 503, "STORAGE_CONFIG");
  return raw;
}

export function isStorageConfigured(): boolean {
  return Boolean((process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function storageAdmin() {
  const client = createSupabaseAdminClient();
  if (!client) throw new MediaUploadError("رفع الصور يحتاج إعداد رابط Supabase ومفتاح الخادم السري. بياناتك لم تُرفع لأي خدمة أخرى.", 503, "STORAGE_NOT_CONFIGURED");
  return client;
}

/** Private bucket, prepared lazily once. Never changes an existing public bucket silently. */
async function ensurePrivateBucket(): Promise<string> {
  if (!bucketReady) {
    bucketReady = (async () => {
      const name = getStorageBucketName();
      const client = storageAdmin();
      const existing = await client.storage.getBucket(name);
      if (existing.data) {
        if (existing.data.public) throw new MediaUploadError("استخدم bucket خاصاً للصور؛ bucket الحالي عام. غيّر SUPABASE_STORAGE_BUCKET.", 503, "PUBLIC_BUCKET_REJECTED");
        return name;
      }
      const errorStatus = String((existing.error as { status?: unknown; statusCode?: unknown } | null)?.statusCode ?? (existing.error as { status?: unknown } | null)?.status ?? "");
      if (existing.error && errorStatus !== "404" && !/not found|does not exist/i.test(existing.error.message)) {
        throw new MediaUploadError("تعذر الاتصال بمخزن الصور. تحقق من إعدادات Supabase وحاول لاحقاً.", 502, "STORAGE_UNREACHABLE");
      }
      const result = await client.storage.createBucket(name, {
        public: false, allowedMimeTypes: ["image/webp"], fileSizeLimit: MAX_STORED_IMAGE_BYTES,
      });
      if (result.error) {
        // Another application instance may have created the bucket concurrently.
        const retry = await client.storage.getBucket(name);
        if (!retry.data || retry.data.public) throw new MediaUploadError("تعذر تجهيز bucket الصور الخاص تلقائياً. تحقق من صلاحية مفتاح الخادم.", 503, "BUCKET_SETUP_FAILED");
      }
      return name;
    })().catch((error: unknown) => { bucketReady = null; throw error; });
  }
  return bucketReady;
}

export function checkUploadRateLimit(userId: string) {
  const now = Date.now();
  const max = positiveEnv("UPLOAD_RATE_LIMIT", 20, 60);
  const item = attempts.get(userId);
  if (item && now < item.until && item.count >= max) throw new MediaUploadError("محاولات رفع كثيرة. استنى بضع دقائق وجرّب تاني.", 429, "RATE_LIMITED");
  attempts.set(userId, !item || now >= item.until ? { count: 1, until: now + 300_000 } : { ...item, count: item.count + 1 });
  if (attempts.size > 1000) for (const [key, value] of attempts) if (value.until < now) attempts.delete(key);
}

async function checkOwnership(userId: string, giftId?: string | null, libraryId?: string | null) {
  if (giftId) {
    if (!UUID.test(giftId)) throw new MediaUploadError("معرّف الهدية غير صالح.");
    const [row] = await db.select({ id: gifts.id }).from(gifts).where(and(eq(gifts.id, giftId), eq(gifts.userId, userId))).limit(1);
    if (!row) throw new MediaUploadError("لا يمكنك رفع صورة لهدية مستخدم آخر.", 403, "FORBIDDEN_GIFT");
  }
  if (libraryId) {
    if (!UUID.test(libraryId)) throw new MediaUploadError("معرّف المكتبة غير صالح.");
    const [row] = await db.select({ id: commercialLibraries.id }).from(commercialLibraries).where(and(eq(commercialLibraries.id, libraryId), eq(commercialLibraries.ownerId, userId))).limit(1);
    if (!row) throw new MediaUploadError("المكتبة ليست ملكك.", 403, "FORBIDDEN_LIBRARY");
  }
}

async function checkQuota(userId: string, addedBytes: number, tx: typeof db = db) {
  const [usage] = await tx.select({ bytes: sql<number>`coalesce(sum(${mediaAssets.sizeBytes}),0)::bigint`, images: sql<number>`count(*)::integer` }).from(mediaAssets).where(and(eq(mediaAssets.userId, userId), eq(mediaAssets.status, "active"), eq(mediaAssets.provider, "supabase")));
  const quota = positiveEnv("STORAGE_USER_QUOTA_MB", 50, 1024) * 1024 * 1024;
  const imageLimit = positiveEnv("STORAGE_USER_MAX_IMAGES", 200, 1000);
  if (Number(usage?.bytes ?? 0) + addedBytes > quota || Number(usage?.images ?? 0) >= imageLimit) {
    throw new MediaUploadError("وصلت لحصة الصور المتاحة لحسابك. احذف الصور غير المستخدمة أولاً.", 413, "STORAGE_QUOTA");
  }
}

async function optimize(buffer: Buffer, declaredMime: string): Promise<Buffer> {
  const mime = declaredMime.toLowerCase().replace("image/jpg", "image/jpeg");
  if (mime && !(ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime)) throw new MediaUploadError("الصيغ المدعومة: JPG وPNG وWebP وGIF وAVIF. ملفات SVG غير مسموحة.", 415, "UNSUPPORTED_TYPE");
  if (activeTransforms >= 2) throw new MediaUploadError("الخادم بيجهز صور حالياً. جرّب كمان لحظة.", 429, "PROCESSING_BUSY");
  activeTransforms++;
  try {
    const image = sharp(buffer, { limitInputPixels: 24_000_000, animated: false, failOn: "error" });
    const meta = await image.metadata();
    const detected: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heif: "image/avif", avif: "image/avif" };
    if (!meta.width || !meta.height || !detected[meta.format ?? ""] || (meta.format === "heif" && meta.compression !== "av1")) throw new Error("invalid image");
    if (mime && detected[meta.format!] !== mime) throw new MediaUploadError("نوع الملف لا يطابق محتوى الصورة الحقيقي.", 415, "TYPE_MISMATCH");
    let output = await image.rotate().resize({ width: IMAGE_MAX_EDGE, height: IMAGE_MAX_EDGE, fit: "inside", withoutEnlargement: true }).webp({ quality: IMAGE_WEBP_QUALITY, effort: 4 }).toBuffer();
    if (output.length > MAX_STORED_IMAGE_BYTES) {
      output = await sharp(output).resize({ width: 1080, height: 1080, fit: "inside", withoutEnlargement: true }).webp({ quality: 65, effort: 4 }).toBuffer();
    }
    if (output.length > MAX_STORED_IMAGE_BYTES) throw new MediaUploadError("الصورة كبيرة جداً بعد الضغط. اختار صورة أصغر.", 413, "OUTPUT_TOO_LARGE");
    return output;
  } catch (error) {
    if (error instanceof MediaUploadError) throw error;
    throw new MediaUploadError("الصورة تالفة أو أبعادها كبيرة جداً. جرّب صورة سليمة أقل من 24 ميجابكسل.", 415, "INVALID_IMAGE");
  } finally { activeTransforms--; }
}

function resultFrom(row: MediaAsset, originalBytes: number, deduplicated: boolean): UploadResult {
  return { id: row.id, url: row.url, provider: "supabase", mimeType: row.mimeType, sizeBytes: row.sizeBytes, purpose: row.purpose, deduplicated, originalBytes, savedBytes: Math.max(0, originalBytes - row.sizeBytes) };
}

export async function uploadAndRecordImage(input: { userId: string; file: File; purpose?: unknown; giftId?: string | null; libraryId?: string | null }): Promise<UploadResult> {
  await checkOwnership(input.userId, input.giftId, input.libraryId);
  if (!input.file.size) throw new MediaUploadError("الصورة فارغة.", 400, "EMPTY_FILE");
  if (input.file.size > MAX_SOURCE_IMAGE_BYTES) throw new MediaUploadError("أقصى حجم للصورة 8 ميجابايت.", 413, "FILE_TOO_LARGE");
  const mime = input.file.type.toLowerCase().replace("image/jpg", "image/jpeg");
  if (mime && !(ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime)) throw new MediaUploadError("ملف صورة فقط؛ SVG غير مدعوم.", 415, "UNSUPPORTED_TYPE");
  const buffer = Buffer.from(await input.file.arrayBuffer());
  const hash = createHash("sha256").update(buffer).digest("hex");
  const dedupKey = `${input.userId}:${hash}`;
  const running = inFlight.get(dedupKey);
  if (running) return { ...(await running), deduplicated: true };

  const task = (async () => {
    const [existing] = await db.select().from(mediaAssets).where(and(eq(mediaAssets.userId, input.userId), eq(mediaAssets.sha256Hash, hash))).limit(1);
    if (existing?.status === "active" && existing.provider === "supabase") return resultFrom(existing, buffer.length, true);
    const optimized = await optimize(buffer, mime);
    const bucket = await ensurePrivateBucket();
    await ensureSupabaseMediaProvider();
    await checkQuota(input.userId, optimized.length);
    const id = existing?.id ?? randomUUID();
    const key = `${input.userId}/${hash}.webp`;
    const client = storageAdmin();
    const { error } = await client.storage.from(bucket).upload(key, new Uint8Array(optimized), { contentType: "image/webp", cacheControl: "31536000", upsert: false });
    const conflict = error && (String((error as { statusCode?: string }).statusCode) === "409" || /already exists|duplicate/i.test(error.message));
    if (error && !conflict) throw new MediaUploadError("تعذر رفع الصورة إلى Supabase Storage. حاول تاني؛ لم نستخدم خدمة بديلة.", 502, "STORAGE_UPLOAD_FAILED");
    const purpose: MediaPurpose = typeof input.purpose === "string" && (MEDIA_PURPOSES as readonly string[]).includes(input.purpose) ? input.purpose as MediaPurpose : "gift_photo";
    const fileKey = `${bucket}/${key}`;
    const url = `/api/media/${id}.webp`;
    // Remote object path is deterministic. A failed DB save can be retried without
    // uploading another copy; Supabase returns 409 for the already-stored object.
    const row = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`farohaa:quota:${input.userId}`}))`);
      const [race] = await tx.select().from(mediaAssets).where(and(eq(mediaAssets.userId, input.userId), eq(mediaAssets.sha256Hash, hash))).limit(1);
      if (race?.status === "active" && race.provider === "supabase") return race;
      const [usage] = await tx.select({ bytes: sql<string>`coalesce(sum(${mediaAssets.sizeBytes}),0)::text`, images: sql<number>`count(*)::integer` }).from(mediaAssets).where(and(eq(mediaAssets.userId, input.userId), eq(mediaAssets.status, "active"), eq(mediaAssets.provider, "supabase")));
      if (Number(usage.bytes) + optimized.length > positiveEnv("STORAGE_USER_QUOTA_MB", 50, 1024) * 1024 * 1024 || Number(usage.images) >= positiveEnv("STORAGE_USER_MAX_IMAGES", 200, 1000)) throw new MediaUploadError("حصة تخزين حسابك وصلت للحد المتاح.", 413, "STORAGE_QUOTA");
      const values = {
        provider: "supabase" as const, providerFileKey: fileKey, url, mimeType: "image/webp", sizeBytes: optimized.length,
        originalName: input.file.name.split(/[/\\]/).pop()!.replace(/[^\p{L}\p{N}._-]/gu, "_").slice(0, 120),
        purpose, status: "active" as const,
        giftId: input.giftId || race?.giftId || null, libraryId: input.libraryId || race?.libraryId || null,
      };
      if (race) return (await tx.update(mediaAssets).set(values).where(and(eq(mediaAssets.id, race.id), eq(mediaAssets.userId, input.userId))).returning())[0];
      return (await tx.insert(mediaAssets).values({ ...values, id, userId: input.userId, sha256Hash: hash }).returning())[0];
    });
    return resultFrom(row, buffer.length, Boolean(conflict));
  })();
  inFlight.set(dedupKey, task);
  try { return await task; } finally { inFlight.delete(dedupKey); }
}

/** JSON containment uses only the media owner's indexed gifts, not a global text scan. */
function referencesUrl(url: string) {
  return sql<boolean>`(${gifts.config} @> ${JSON.stringify({ photoUrl: url })}::jsonb
    or ${gifts.config} @> ${JSON.stringify({ photos: [{ url }] })}::jsonb
    or ${gifts.config} @> ${JSON.stringify({ memories: [{ photo: url }] })}::jsonb)`;
}

export async function canReadMedia(asset: MediaAsset, viewerId?: string): Promise<boolean> {
  if (viewerId === asset.userId) return true;
  const [publicGift] = await db.select({ id: gifts.id }).from(gifts).where(and(
    eq(gifts.userId, asset.userId), eq(gifts.status, "published"),
    sql`(${gifts.unlockAt} is null or ${gifts.unlockAt} <= now())`, referencesUrl(asset.url),
    sql`not exists (select 1 from public.gift_links gl where gl.gift_id = ${gifts.id} and gl.token = ${gifts.token} and (not gl.is_active or (gl.expires_at is not null and gl.expires_at <= now())))`,
  )).limit(1);
  return Boolean(publicGift);
}

function ownedStorageObject(asset: MediaAsset): { bucket: string; key: string } {
  const slash = asset.providerFileKey.indexOf("/");
  if (slash < 1) throw new MediaUploadError("مسار الصورة غير صالح.", 404);
  const bucket = asset.providerFileKey.slice(0, slash);
  const key = asset.providerFileKey.slice(slash + 1);
  if (bucket !== getStorageBucketName() || key !== `${asset.userId}/${asset.sha256Hash}.webp` || asset.url !== `/api/media/${asset.id}.webp`) {
    throw new MediaUploadError("مسار الصورة لا يطابق مالكها.", 403, "INVALID_STORAGE_PATH");
  }
  return { bucket, key };
}

/** Signs a private Supabase object; application servers never proxy full image bytes. */
export async function createMediaReadUrl(asset: MediaAsset): Promise<string> {
  const { bucket, key } = ownedStorageObject(asset);
  const cached = signedUrls.get(asset.id);
  if (cached && cached.until > Date.now()) return cached.url;
  const { data, error } = await storageAdmin().storage.from(bucket).createSignedUrl(key, 300);
  if (error || !data?.signedUrl) throw new MediaUploadError("تعذر قراءة الصورة حالياً.", 502, "STORAGE_READ_FAILED");
  if (signedUrls.size > 128) signedUrls.clear();
  signedUrls.set(asset.id, { url: data.signedUrl, until: Date.now() + 180_000 });
  return data.signedUrl;
}

export async function deleteUserMediaAsset(userId: string, id: string): Promise<{ ok: boolean; remoteDeleted: boolean }> {
  if (!UUID.test(id)) return { ok: false, remoteDeleted: false };
  const [asset] = await db.select().from(mediaAssets).where(and(eq(mediaAssets.id, id), eq(mediaAssets.userId, userId), eq(mediaAssets.status, "active"))).limit(1);
  if (!asset) return { ok: false, remoteDeleted: false };
  const [used] = await db.select({ id: gifts.id }).from(gifts).where(and(eq(gifts.userId, userId), referencesUrl(asset.url))).limit(1);
  if (used) throw new MediaUploadError("الصورة مستخدمة في هدية. احذفها من تخصيص الهدية أولاً.", 409, "IMAGE_IN_USE");
  let remoteDeleted = false;
  if (asset.provider === "supabase") {
    const { bucket, key } = ownedStorageObject(asset);
    const { error } = await storageAdmin().storage.from(bucket).remove([key]);
    if (error) throw new MediaUploadError("تعذر حذف الملف من المخزن، فاحتفظنا بسجله. حاول لاحقاً.", 502, "STORAGE_DELETE_FAILED");
    remoteDeleted = true;
  }
  await db.update(mediaAssets).set({ status: "deleted" }).where(and(eq(mediaAssets.id, id), eq(mediaAssets.userId, userId)));
  signedUrls.delete(id);
  return { ok: true, remoteDeleted };
}

export function extractMediaUrlsFromConfig(config: GiftConfig | null | undefined): string[] {
  if (!config) return [];
  return [...new Set([config.photoUrl, ...(config.photos ?? []).map(item => item.url), ...(config.memories ?? []).map(item => item.photo)].filter((url): url is string => Boolean(url)))];
}
