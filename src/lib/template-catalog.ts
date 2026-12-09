// Template catalog backed by the database (Supabase/PostgreSQL) with the static
// catalog as a safe fallback, so the builder keeps working even before the
// templates table is populated.

import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { templates } from "@/db/schema";
import { TEMPLATES, getTemplate, isKnownTemplateId, type GiftTemplate } from "@/lib/templates";

type TemplateRow = typeof templates.$inferSelect;

function text(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

export function rowToTemplate(row: TemplateRow): GiftTemplate {
  const base = getTemplate(row.id);
  const def = (row.definition ?? {}) as Partial<GiftTemplate>;
  const effect = def.effect === "hearts" || def.effect === "stars" || def.effect === "confetti" ? def.effect : base.effect;
  const features = Array.isArray(def.features)
    ? def.features.filter((item): item is string => typeof item === "string").slice(0, 8)
    : base.features;

  return {
    id: isKnownTemplateId(row.id) ? base.id : row.id,
    name: text(row.name, text(def.name, base.name)),
    tagline: text(row.tagline, text(def.tagline, base.tagline)),
    description: text(row.description, text(def.description, base.description)),
    emoji: text(row.emoji, text(def.emoji, base.emoji)),
    occasion: text(row.occasion, text(def.occasion, base.occasion)),
    effect,
    pageBg: text(def.pageBg, base.pageBg),
    primary: text(def.primary, base.primary),
    accent: text(def.accent, base.accent),
    soft: text(def.soft, base.soft),
    features: features.length ? features : base.features,
    closedCta: text(def.closedCta, base.closedCta),
    stageHint: text(def.stageHint, base.stageHint),
  };
}

/** Active templates for the builder gallery, ordered by sort_order. */
export async function listActiveTemplates(): Promise<GiftTemplate[]> {
  try {
    const rows = await db
      .select()
      .from(templates)
      .where(eq(templates.isActive, true))
      .orderBy(asc(templates.sortOrder), asc(templates.name));
    if (rows.length) return rows.map(rowToTemplate);
  } catch {
    // Table missing or database unavailable → fall back to the static catalog.
  }
  return TEMPLATES;
}

/** Single template definition (gift page / OG image), falling back to the static catalog. */
export async function getTemplateById(id: string): Promise<GiftTemplate> {
  try {
    const [row] = await db.select().from(templates).where(eq(templates.id, id)).limit(1);
    if (row) return rowToTemplate(row);
  } catch {
    // Fall back to the static catalog.
  }
  return getTemplate(id);
}
