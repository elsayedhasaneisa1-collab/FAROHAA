"use client";

import { ALLOWED_IMAGE_MIMES, MAX_SOURCE_IMAGE_BYTES } from "@/lib/media-config";

/** Saves mobile bandwidth before the server performs authoritative decoding,
 * metadata stripping and WebP compression. No external upload service is used.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  const mime = file.type.toLowerCase().replace("image/jpg", "image/jpeg");
  if (file.size > MAX_SOURCE_IMAGE_BYTES) throw new Error("أقصى حجم للصورة 8 ميجابايت.");
  if (mime && !(ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime)) throw new Error("ارفع صورة JPG أو PNG أو WebP أو GIF أو AVIF.");
  // Smaller files go straight through, avoiding unnecessary recompression/decoding on mobile.
  if (file.size < 700 * 1024 || typeof createImageBitmap !== "function") return file;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    if (bitmap.width * bitmap.height > 24_000_000) throw new Error("أبعاد الصورة كبيرة جداً. اختار صورة أقل من 24 ميجابكسل.");
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", .86));
    canvas.width = canvas.height = 1;
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
  } catch (error) {
    if (error instanceof Error && error.message.includes("ميجابكسل")) throw error;
    // Some mobile browsers cannot decode AVIF/GIF via createImageBitmap. The server
    // can validate and optimize those files; do not reject an otherwise valid image.
    return file;
  } finally { bitmap?.close(); }
}
