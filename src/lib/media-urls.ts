import type { GiftConfig } from "@/lib/templates";

/** Collects all image URLs referenced inside a gift's customization config. */
export function extractMediaUrlsFromConfig(config: GiftConfig | null | undefined): string[] {
  if (!config) return [];
  const urls = new Set<string>();

  if (config.photoUrl) urls.add(config.photoUrl);

  if (Array.isArray(config.gallery)) {
    for (const photo of config.gallery) {
      if (photo?.url) urls.add(photo.url);
    }
  }

  if (Array.isArray(config.photos)) {
    for (const photo of config.photos) {
      if (photo?.url) urls.add(photo.url);
    }
  }

  if (Array.isArray(config.timeline)) {
    for (const item of config.timeline) {
      if (item?.photo) urls.add(item.photo);
    }
  }

  // Tolerant read of legacy memory photos in older stored configs.
  const legacyMemories = (config as { memories?: Array<{ photo?: string }> }).memories;
  if (Array.isArray(legacyMemories)) {
    for (const memory of legacyMemories) {
      if (memory?.photo) urls.add(memory.photo);
    }
  }

  return [...urls];
}
