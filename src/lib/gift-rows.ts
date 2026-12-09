import type { Gift } from "@/db/schema";
import type { GiftConfig } from "@/lib/templates";

export type GiftRow = {
  id: string;
  token: string;
  template: string;
  config: GiftConfig | null;
  recipientName: string;
  occasion: string;
  effect: string;
  openedAt: string | null;
  createdAt: string;
  unlockAt: string | null;
  isLocked: boolean;
  reaction: string;
  reply: string;
  repliedAt: string | null;
};

export function isGiftLocked(gift: Pick<Gift, "unlockAt">, now: number = Date.now()): boolean {
  return !!gift.unlockAt && gift.unlockAt.getTime() > now;
}

export function toGiftRow(gift: Gift, now: number = Date.now()): GiftRow {
  return {
    id: gift.id,
    token: gift.token,
    template: gift.template,
    config: gift.config ?? null,
    recipientName: gift.recipientName,
    occasion: gift.occasion,
    effect: gift.effect,
    openedAt: gift.openedAt?.toISOString() ?? null,
    createdAt: gift.createdAt.toISOString(),
    unlockAt: gift.unlockAt?.toISOString() ?? null,
    isLocked: isGiftLocked(gift, now) && !gift.openedAt,
    reaction: gift.reaction,
    reply: gift.reply,
    repliedAt: gift.repliedAt?.toISOString() ?? null,
  };
}
