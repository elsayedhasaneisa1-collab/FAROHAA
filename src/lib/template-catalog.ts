import { db } from "@/db";
import { templates } from "@/db/schema";
import { TEMPLATES, defaultConfig, type GiftTemplate } from "@/lib/templates";

/** The code catalog is authoritative for the currently offered free templates.
 * No SQL script, seed job, or database read is required to display a new template.
 */
export function getCodeTemplates(): GiftTemplate[] {
  return TEMPLATES;
}

/** Idempotently mirrors a built-in template before saving a gift. This satisfies
 * existing gifts.template foreign keys without manual SQL for every new template.
 * It does not overwrite existing commercial records, prices, or legacy gifts.
 */
export async function ensureCodeTemplateRegistered(id: string): Promise<boolean> {
  const template = TEMPLATES.find((item) => item.id === id);
  if (!template) return false;
  await db.insert(templates).values({
    id: template.id,
    name: template.name,
    tagline: template.tagline,
    description: template.description,
    emoji: template.emoji,
    occasion: template.occasion,
    defaultEffect: template.effect,
    pageBg: template.pageBg,
    primaryColor: template.primary,
    accentColor: template.accent,
    softColor: template.soft,
    closedCta: template.closedCta,
    stageHint: template.stageHint,
    features: template.features,
    defaultConfig: defaultConfig(template.id),
    isFree: true,
    priceCents: 0,
    isActive: true,
    sortOrder: TEMPLATES.indexOf(template),
  }).onConflictDoNothing({ target: templates.id });
  return true;
}
