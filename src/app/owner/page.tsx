import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, giftLinks, gifts, platformSettings, templates, users } from "@/db/schema";
import { OwnerConsole, type OwnerGiftRow, type OwnerLogRow, type OwnerSettings, type OwnerStats, type OwnerTemplateRow, type OwnerUserRow } from "@/components/owner/owner-console";
import { getOwnerAccess } from "@/lib/owner";

export const dynamic = "force-dynamic";

export default async function OwnerPage() {
  // Layout already blocks anonymous/non-owner renders; double-check server-side.
  const access = await getOwnerAccess();
  if (!access.allowed) return null;

  const [userRows, templateRows, giftRows, logRows, settingRows] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role, isActive: users.isActive, createdAt: users.createdAt })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(200),
    db
      .select({ id: templates.id, name: templates.name, emoji: templates.emoji, isFree: templates.isFree, isActive: templates.isActive, sortOrder: templates.sortOrder })
      .from(templates)
      .orderBy(templates.sortOrder),
    db
      .select({
        id: gifts.id,
        token: gifts.token,
        recipientName: gifts.recipientName,
        senderName: gifts.senderName,
        status: gifts.status,
        template: gifts.template,
        createdAt: gifts.createdAt,
        userEmail: users.email,
      })
      .from(gifts)
      .leftJoin(users, eq(gifts.userId, users.id))
      .orderBy(desc(gifts.createdAt))
      .limit(80),
    db
      .select({ id: auditLogs.id, action: auditLogs.action, entityType: auditLogs.entityType, entityId: auditLogs.entityId, createdAt: auditLogs.createdAt, actorName: users.name })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorId, users.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(40),
    db.select().from(platformSettings),
  ]);

  const countResult = await db.execute(sql`
    SELECT
      (SELECT count(*) FROM ${users})::int AS users,
      (SELECT count(*) FROM ${users} WHERE ${users.isActive} = true)::int AS active_users,
      (SELECT count(*) FROM ${gifts})::int AS gifts,
      (SELECT count(*) FROM ${gifts} WHERE ${gifts.status} = 'published')::int AS published,
      (SELECT count(*) FROM ${templates})::int AS templates,
      (SELECT count(*) FROM ${templates} WHERE ${templates.isActive} = true)::int AS active_templates,
      COALESCE((SELECT sum(${giftLinks.openCount}) FROM ${giftLinks}), 0)::int AS opens
  `);
  const count = ((countResult as unknown as { rows?: Record<string, number>[] }).rows ?? [])[0];

  const stats: OwnerStats = {
    users: Number(count?.users ?? 0),
    activeUsers: Number(count?.active_users ?? 0),
    gifts: Number(count?.gifts ?? 0),
    published: Number(count?.published ?? 0),
    templates: Number(count?.templates ?? 0),
    activeTemplates: Number(count?.active_templates ?? 0),
    opens: Number(count?.opens ?? 0),
  };

  const settingsMap = new Map(settingRows.map((row) => [row.key, row.value]));
  const asBool = (key: string, fallback: boolean) => {
    const value = settingsMap.get(key);
    return typeof value === "boolean" ? value : fallback;
  };
  const asString = (key: string, fallback: string) => {
    const value = settingsMap.get(key);
    return typeof value === "string" && value ? value : fallback;
  };

  const settings: OwnerSettings = {
    site_name: asString("site_name", "فرحة ديجيتال"),
    allow_signups: asBool("allow_signups", true),
    maintenance_mode: asBool("maintenance_mode", false),
    default_template: asString("default_template", "royal"),
  };

  const serializedUsers: OwnerUserRow[] = userRows.map((u) => ({ ...u, role: u.role, createdAt: u.createdAt.toISOString() }));
  const serializedTemplates: OwnerTemplateRow[] = templateRows;
  const serializedGifts: OwnerGiftRow[] = giftRows.map((g) => ({ ...g, status: g.status ?? "published", createdAt: g.createdAt.toISOString() }));
  const serializedLogs: OwnerLogRow[] = logRows.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }));

  return (
    <>
      <div className="border-b-2 border-ink bg-lime">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <Link href="/owner/marketplace" className="inline-flex items-center gap-2 font-display text-xl transition hover:-translate-y-0.5">
            🛍️ لوحة السوق متعدد البائعين — البائعون · المنتجات · العمولات · السحوبات · الكوبونات
          </Link>
          <Link href="/owner/marketplace" className="btn btn-ink btn-sm">فتح لوحة السوق</Link>
        </div>
      </div>
      <OwnerConsole
        stats={stats}
        users={serializedUsers}
        templates={serializedTemplates}
        gifts={serializedGifts}
        logs={serializedLogs}
        settings={settings}
      />
    </>
  );
}
