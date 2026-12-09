"use server";

import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, gifts, platformSettings, templates, users, type GiftStatus } from "@/db/schema";
import { requireOwnerUser } from "@/lib/owner";

export type OwnerActionResult = { ok: true } | { ok: false; error: string };

async function writeAudit(input: {
  actorId: string;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}) {
  await db.insert(auditLogs).values({
    actorId: input.actorId,
    action: input.action,
    entityType: input.entityType ?? "",
    entityId: input.entityId ?? "",
    metadata: input.metadata ?? {},
  });
}

function safeStatus(value: string): GiftStatus | null {
  return value === "draft" || value === "published" || value === "archived" ? value : null;
}

/** Enable/disable a user account. Owners cannot disable themselves. */
export async function setUserActiveAction(userId: string, active: boolean): Promise<OwnerActionResult> {
  try {
    const actor = await requireOwnerUser();
    if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, error: "معرّف غير صالح" };
    if (userId === actor.id && !active) return { ok: false, error: "لا يمكنك تعطيل حساب المالك الحالي" };

    const [target] = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
    if (!target) return { ok: false, error: "المستخدم غير موجود" };
    if (target.role === "owner" && !active) return { ok: false, error: "لا يمكن تعطيل حساب مالك آخر من اللوحة" };

    await db.update(users).set({ isActive: active, updatedAt: new Date() }).where(eq(users.id, userId));
    await writeAudit({ actorId: actor.id, action: active ? "user.enable" : "user.disable", entityType: "user", entityId: userId });
    revalidatePath("/owner");
    return { ok: true };
  } catch {
    return { ok: false, error: "غير مصرح لك بتنفيذ هذه العملية" };
  }
}

/** Show/hide a template in the builder catalog. */
export async function setTemplateActiveAction(templateId: string, active: boolean): Promise<OwnerActionResult> {
  try {
    const actor = await requireOwnerUser();
    const [row] = await db.select({ id: templates.id }).from(templates).where(eq(templates.id, templateId)).limit(1);
    if (!row) return { ok: false, error: "القالب غير موجود" };

    await db.update(templates).set({ isActive: active, updatedAt: new Date() }).where(eq(templates.id, templateId));
    await writeAudit({ actorId: actor.id, action: active ? "template.show" : "template.hide", entityType: "template", entityId: templateId });
    revalidatePath("/owner");
    revalidatePath("/dashboard/new");
    return { ok: true };
  } catch {
    return { ok: false, error: "غير مصرح لك بتنفيذ هذه العملية" };
  }
}

/** Change a published gift/site status (publish / archive / draft). */
export async function setGiftStatusAction(giftId: string, status: string): Promise<OwnerActionResult> {
  try {
    const actor = await requireOwnerUser();
    const next = safeStatus(status);
    if (!next) return { ok: false, error: "حالة غير صالحة" };
    if (!/^[0-9a-f-]{36}$/i.test(giftId)) return { ok: false, error: "معرّف غير صالح" };

    const [row] = await db.select({ id: gifts.id, token: gifts.token }).from(gifts).where(eq(gifts.id, giftId)).limit(1);
    if (!row) return { ok: false, error: "الموقع غير موجود" };

    await db.update(gifts).set({ status: next, updatedAt: new Date() }).where(eq(gifts.id, giftId));
    await writeAudit({ actorId: actor.id, action: `gift.${next}`, entityType: "gift", entityId: giftId, metadata: { token: row.token } });
    revalidatePath("/owner");
    return { ok: true };
  } catch {
    return { ok: false, error: "غير مصرح لك بتنفيذ هذه العملية" };
  }
}

const SETTING_KEYS = ["site_name", "allow_signups", "maintenance_mode", "default_template"] as const;
type SettingKey = (typeof SETTING_KEYS)[number];

function normalizeSetting(key: SettingKey, raw: FormDataEntryValue | null): unknown {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (key === "site_name") return value.slice(0, 80) || "فرحة ديجيتال";
  if (key === "default_template") return /^[a-z0-9_-]{2,40}$/.test(value) ? value : "royal";
  if (key === "allow_signups" || key === "maintenance_mode") return value === "true";
  return value;
}

/** Persist platform settings in platform_settings (real database rows). */
export async function updatePlatformSettingsAction(formData: FormData): Promise<OwnerActionResult> {
  try {
    const actor = await requireOwnerUser();

    for (const key of SETTING_KEYS) {
      if (!formData.has(key)) continue;
      const value = normalizeSetting(key, formData.get(key));
      await db
        .insert(platformSettings)
        .values({ key, value: value as never, updatedBy: actor.id, updatedAt: new Date() })
        .onConflictDoUpdate({ target: platformSettings.key, set: { value: value as never, updatedBy: actor.id, updatedAt: new Date() } });
    }

    await writeAudit({ actorId: actor.id, action: "settings.update", entityType: "platform_settings" });
    revalidatePath("/owner");
    return { ok: true };
  } catch {
    return { ok: false, error: "تعذر حفظ الإعدادات أو أنك غير مصرح" };
  }
}

/** Owner-only audit log feed helper used by the page (kept server-side). */
export async function listRecentAuditLogs(limit = 40) {
  await requireOwnerUser();
  return db
    .select({ id: auditLogs.id, action: auditLogs.action, entityType: auditLogs.entityType, entityId: auditLogs.entityId, createdAt: auditLogs.createdAt, actorName: users.name })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorId, users.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
}

export async function ownerGuardCheck(): Promise<boolean> {
  try {
    await requireOwnerUser();
    return true;
  } catch {
    return false;
  }
}
