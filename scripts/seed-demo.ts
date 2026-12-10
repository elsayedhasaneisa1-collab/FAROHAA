/**
 * Demo accounts for local/preview environments only.
 *   npx tsx --tsconfig tsconfig.json scripts/seed-demo.ts
 * Never run this against production: it creates known passwords.
 */
import { eq, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { products, sellers, shops, stores, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth";

const ACCOUNTS = [
  { email: "admin@farha.local", name: "إدارة فرحة", password: "FarhaAdmin!2026", role: "owner" as const },
  { email: "seller@farha.local", name: "استوديو الفرحة", password: "FarhaSeller!2026", role: "merchant" as const },
  { email: "customer@farha.local", name: "عميل فرحة", password: "FarhaCustomer!2026", role: "user" as const },
];

async function upsertUser(email: string, name: string, password: string, role: "owner" | "merchant" | "user") {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) return existing.id;
  const [row] = await db
    .insert(users)
    .values({ email, name, role, passwordHash: await hashPassword(password) })
    .returning({ id: users.id });
  return row.id;
}

async function main() {
  const ids: Record<string, string> = {};
  for (const account of ACCOUNTS) {
    ids[account.email] = await upsertUser(account.email, account.name, account.password, account.role);
  }

  // Approved shop/store for the demo seller.
  let [seller] = await db.select().from(sellers).where(eq(sellers.userId, ids["seller@farha.local"])).limit(1);
  if (!seller) {
    [seller] = await db.insert(sellers).values({ userId: ids["seller@farha.local"], commissionRateBps: 1500 }).returning();
    await db.insert(stores).values({
      sellerId: seller.id,
      slug: "farha-studio",
      name: "استوديو الفرحة",
      description: "قوالب هدايا رقمية تفاعلية للمناسبات السعيدة — تصميم يدوي وتخصيص كامل.",
    });
  }
  let [store] = await db.select().from(stores).where(eq(stores.sellerId, seller.id)).limit(1);
  let [shop] = await db.select().from(shops).where(eq(shops.ownerId, ids["seller@farha.local"])).limit(1);
  if (!shop) {
    [shop] = await db
      .insert(shops)
      .values({ ownerId: ids["seller@farha.local"], name: store.name, slug: store.slug, status: "approved", approvedAt: new Date() })
      .returning();
  }

  const [existingProduct] = await db.select({ id: products.id }).from(products).where(eq(products.sellerId, seller.id)).limit(1);
  if (!existingProduct) {
    await db.insert(products).values([
      {
        sellerId: seller.id,
        storeId: store.id,
        shopId: shop.id,
        slug: "eid-royal-template",
        title: "قالب العيد الملكي — هدية تفاعلية",
        description: "قالب هدية رقمية فاخر بمناسبة العيد: غلاف متحرك، رسالة مخصصة، صور وذكريات، ورابط مشاركة جاهز. يُسلّم ملف التصميم عالي الجودة بعد الشراء مع ترخيص شخصي.",
        occasion: "العيد",
        features: ["غلاف متحرك", "صور وذكريات", "موسيقى خلفية", "تخصيص كامل للرسالة", "رابط مشاركة فوري"],
        images: [],
        designFiles: [],
        baseTemplate: "eid",
        priceCents: 20000,
        salePriceCents: 15000,
        saleEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        status: "approved",
        isActive: true,
        isOneTime: true,
        downloadLimit: 5,
        downloadFileUrl: "farha-media/private/demo/eid-royal-template.webp",
      },
      {
        sellerId: seller.id,
        storeId: store.id,
        shopId: shop.id,
        slug: "graduation-memory-book",
        title: "كتيّب تخرج رقمي",
        description: "كتيّب تخرج تفاعلي بصفحات قابلة للتخصيص: صور، رسائل أصدقاء، وخريطة إنجازات. ملف تصميم Editable يُسلَّم بعد الشراء.",
        occasion: "نجاح وإنجاز",
        features: ["صفحات قابلة للتخصيص", "خطوط عربية", "تسليم ملف تصميم"],
        images: [],
        designFiles: [],
        baseTemplate: "graduation",
        priceCents: 12000,
        status: "approved",
        isActive: true,
        isOneTime: true,
        downloadFileUrl: "farha-media/private/demo/graduation-memory-book.webp",
      },
    ]);
  } else {
    await db.update(products).set({ shopId: shop.id, isActive: true }).where(eq(products.sellerId, seller.id));
  }

  // Fund the demo customer through the audited admin path (keeps ledger == balance).
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('request.jwt.claim.sub', ${ids["admin@farha.local"]}, true)`);
    await tx.execute(sql`select public.admin_topup(${ids["customer@farha.local"]}::uuid, 250::numeric, ${"DEMO-SEED-1"}, 'رصيد تجريبي')`);
  });

  console.log("Demo accounts ready:");
  for (const a of ACCOUNTS) console.log(` - ${a.email} / ${a.password} (${a.role})`);
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});
