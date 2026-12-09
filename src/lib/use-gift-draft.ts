"use client";

import { useEffect, useState } from "react";
import { TEMPLATES, type GiftConfig, type TemplateId } from "@/lib/templates";

export type GiftDraft = {
  templateId: TemplateId; config: GiftConfig; recipientName: string; senderName: string;
  occasion: string; message: string; surpriseUrl: string; effect: string;
  scheduled: boolean; unlockAt: string;
};

/** Small, per-account, seven-day local draft. Never stores images as base64,
 * passwords, tokens, or files. Storage denial must not block gift publication.
 */
export function useGiftDraft(userId: string, data: GiftDraft, enabled: boolean, dirty: boolean) {
  const key = `farohaa:draft:v1:${userId}`;
  const [candidate, setCandidate] = useState<GiftDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const serialized = JSON.stringify(data);

  useEffect(() => {
    if (!enabled || !userId) return;
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(key);
        if (raw && raw.length <= 65_536) {
          const value = JSON.parse(raw);
          const draft = value?.data;
          const stringsValid = draft && ["recipientName", "senderName", "occasion", "message", "surpriseUrl", "effect", "unlockAt"].every(field => typeof draft[field] === "string" && draft[field].length <= 2000);
          const configValid = draft?.config && typeof draft.config === "object" && !Array.isArray(draft.config)
            && ["christmasMessage", "newYearWish", "closing", "photoUrl"].every(field => draft.config[field] === undefined || typeof draft.config[field] === "string")
            && (draft.config.photos === undefined || (Array.isArray(draft.config.photos) && draft.config.photos.length <= 3 && draft.config.photos.every((photo: unknown) => {
              if (!photo || typeof photo !== "object") return false;
              const item = photo as Record<string, unknown>;
              return typeof item.url === "string" && typeof item.id === "string" && (item.caption === undefined || typeof item.caption === "string");
            })));
          if (value.version === 1 && typeof value.savedAt === "number" && Date.now() - value.savedAt >= 0 && Date.now() - value.savedAt < 7 * 86400000 && stringsValid && configValid && typeof draft.scheduled === "boolean" && TEMPLATES.some(t => t.id === draft.templateId)) {
            setCandidate(draft as GiftDraft);
          } else { localStorage.removeItem(key); }
        }
      } catch { setUnavailable(true); }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [key, userId, enabled]);

  useEffect(() => {
    if (!enabled || !ready || candidate || !dirty || unavailable || !userId) return;
    const timer = window.setTimeout(() => {
      try {
        if (serialized.length > 60_000) return;
        localStorage.setItem(key, JSON.stringify({ version: 1, savedAt: Date.now(), data: JSON.parse(serialized) }));
        setSaved(true);
      } catch { setUnavailable(true); }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [enabled, ready, candidate, dirty, unavailable, key, serialized, userId]);

  function clear() {
    try { localStorage.removeItem(key); } catch { /* optional browser storage */ }
    setCandidate(null); setSaved(false);
  }
  function restore() {
    const draft = candidate;
    setCandidate(null);
    return draft;
  }
  return { candidate, saved, unavailable, clear, restore };
}
