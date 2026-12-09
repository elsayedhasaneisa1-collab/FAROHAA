// Browser-safe resource limits shared by uploader and server.
export const MAX_SOURCE_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_STORED_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_MAX_EDGE = 1440;
export const IMAGE_WEBP_QUALITY = 78;
export const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"] as const;
export const MEDIA_PURPOSES = ["gift_photo", "memory_photo", "customization_photo", "template_cover", "library_asset", "avatar"] as const;
