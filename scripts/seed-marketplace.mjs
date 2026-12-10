// =============================================================================
// FARHA DIGITAL — Multi-Vendor Marketplace seed (idempotent, real records).
// Creates: owner login, an approved demo seller + store, occasion categories,
// approved products, default marketplace settings and two real coupons.
//
// Run:  node --env-file=.env scripts/seed-marketplace.mjs
// =============================================================================
import { scryptSync, randomBytes } from "node:crypto";
import pg from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is required (run with --env-file=.env)");
  process.exit(1);
}
const client = new pg.Client({ connectionString });

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

async function q(text, params = []) {
  return client.query(text, params);
}

const CATEGORIES = [
  ["birthday", "أعياد ميلاد", "🎂", 1],
  ["wedding", "خطوبة وزواج", "💍", 2],
  ["graduation", "تخرج ونجاح", "🎓", 3],
  ["mothers-day", "عيد الأم", "💐", 4],
  ["eid", "أعياد ومناسبات دينية", "🌙", 5],
  ["love", "حب ورومانسية", "❤️", 6],
  ["thanks", "شكر وتقدير", "🙏", 7],
  ["newborn", "مولود جديد", "👶", 8],
];

const PRODUCTS = [
  {
    slug: "farha-birthday-interactive-box",
    category: "birthday",
    title: "صندوق عيد الميلاد التفاعلي",
    subtitle: "هدية رقمية تتفتح بالكونفيتي ورسالتك وصورك",
    description:
      "هدية عيد ميلاد رقمية متكاملة: صندوق ثلاثي الأبعاد يُفتح بحركة مفاجئة، كونفيتي وأصوات احتفال، رسالة باسم المستلم، وصور تظهر داخل المشهد. تستلم رابط المعاينة والتخصيص خلال 24 ساعة، مع ملف تصميم قابل للتعديل.",
    features: ["مشهد فتح تفاعلي بالكونفيتي والقلوب", "رسالة مخصصة + اسم المستلم", "حتى 5 صور داخل الهدية", "رابط مشاركة خاص + نسخة PDF للطباعة", "تسليم خلال 24 ساعة"],
    price: 20000,
    discount: 16000,
  },
  {
    slug: "farha-graduation-premium-gift",
    category: "graduation",
    title: "هدية التخرج الفاخرة — درع رقمي متحرك",
    subtitle: "احتفل بالتخرج بدرع تهنئة متحرك وشهادة قابلة للطباعة",
    description:
      "درع تخرج رقمي فاخر بهوية بصرية ذهبية، أنيميشن ترفع القبعة والشهادة، وعبارات تهنئة باسم الخريج والكلية. يشمل نسخة فيديو للمشاركة ونسخة PDF عالية الجودة للطباعة.",
    features: ["أنيميشن تخرج حصري", "اسم الخريج والكلية والسنة", "فيديو 1080p للمشاركة", "PDF A4 جاهز للطباعة", "تصميم قابل للتخصيص بالكامل"],
    price: 25000,
    discount: 0,
  },
  {
    slug: "farha-eid-digital-eidiya",
    category: "eid",
    title: "عيدية فرحة الرقمية — بطاقة ومعايدة متحركة",
    subtitle: "عيدية أنيقة برسالة وعدّاد فرحة وتأثير هلال",
    description:
      "بطاقة عيد رقمية تفاعلية بطابع شرقي: هلال ونجوم متحركة، رسالة معايدة شخصية، ومفاجأة تظهر بعد فتح البطاقة. مثالية للمعايدة على واتساب.",
    features: ["تصميم عيد أصيل بالخط العربي", "رسالة شخصية واسم المُهدي", "تأثير هلال ونجوم وكونفيتي", "رابط يعمل على الموبايل فوراً"],
    price: 12000,
    discount: 9000,
  },
  {
    slug: "farha-wedding-love-story",
    category: "wedding",
    title: "هدية الخطوبة — قصة حب رقمية",
    subtitle: "صفحة حب تفاعلية تحكي قصة العروسين بالصور والكلمات",
    description:
      "صفحة هدية رومانسية للخطوبة والزواج: خط زمني لقصة الحب، صور العروسين، رسائل من الأهل والأصدقاء، ومشهد خواتم متحرك. رابط خاص يمكن مشاركته مع المدعوين.",
    features: ["خط زمني لقصة الحب", "معرض صور حتى 12 صورة", "رسائل تهنئة من الأصدقاء", "مشهد خواتم وقلوب متحرك", "خصوصية كاملة برابط عشوائي"],
    price: 30000,
    discount: 24000,
  },
];

async function main() {
  await client.connect();
  console.log("Connected to database.");

  // ---- Users (owner + demo seller) ---------------------------------------
  const ownerHash = hashPassword("Farha@2026");
  const sellerHash = hashPassword("Farha@2026");

  const ownerRes = await q(
    `INSERT INTO users (email, name, password_hash, role, is_active)
     VALUES ('owner@farha.digital', 'مالك فرحة', $1, 'owner', true)
     ON CONFLICT (email) DO UPDATE SET role = 'owner', is_active = true, password_hash = EXCLUDED.password_hash, updated_at = now()
     RETURNING id`,
    [ownerHash],
  );
  const ownerId = ownerRes.rows[0].id;

  const sellerUserRes = await q(
    `INSERT INTO users (email, name, password_hash, role, is_active)
     VALUES ('seller@farha.digital', 'بائع فرحة الرسمي', $1, 'merchant', true)
     ON CONFLICT (email) DO UPDATE SET role = 'merchant', is_active = true, password_hash = EXCLUDED.password_hash, updated_at = now()
     RETURNING id`,
    [sellerHash],
  );
  const sellerUserId = sellerUserRes.rows[0].id;

  // ---- Categories ----------------------------------------------------------
  const categoryIdBySlug = new Map();
  for (const [slug, nameAr, icon, sortOrder] of CATEGORIES) {
    const res = await q(
      `INSERT INTO product_categories (slug, name_ar, icon, sort_order, is_active)
       VALUES ($1, $2, $3, $4, true)
       ON CONFLICT (slug) DO UPDATE SET name_ar = EXCLUDED.name_ar, icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order, updated_at = now()
       RETURNING id`,
      [slug, nameAr, icon, sortOrder],
    );
    categoryIdBySlug.set(slug, res.rows[0].id);
  }

  // ---- Seller + store ------------------------------------------------------
  const sellerRes = await q(
    `INSERT INTO sellers (user_id, status, display_name, phone, commission_rate_bps)
     VALUES ($1, 'approved', 'متجر فرحة الرسمي', '01000000000', NULL)
     ON CONFLICT (user_id) DO UPDATE SET status = 'approved', display_name = EXCLUDED.display_name, updated_at = now()
     RETURNING id`,
    [sellerUserId],
  );
  const sellerId = sellerRes.rows[0].id;

  const storeRes = await q(
    `INSERT INTO stores (seller_id, slug, name, tagline, description, is_active, category_id)
     VALUES ($1, 'farha-official-store', 'متجر فرحة الرسمي', 'هدايا رقمية مصنوعة بحب من فريق فرحة',
             'المتجر الرسمي لمنصة فرحة ديجيتال: قوالب وهدايا تفاعلية أصلية، تصاميم قابلة للتخصيص، وتسليم رقمي سريع. كل عملية شراء تمر بمراجعة الدفع اليدوي من إدارة المنصة لضمان حقوق العميل والبائع.',
             true, $2)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, is_active = true, updated_at = now()
     RETURNING id`,
    [sellerId, categoryIdBySlug.get("birthday")],
  );
  const storeId = storeRes.rows[0].id;

  // ---- Products ------------------------------------------------------------
  for (const p of PRODUCTS) {
    const categoryId = categoryIdBySlug.get(p.category);
    await q(
      `INSERT INTO products
        (seller_id, store_id, category_id, title, slug, subtitle, description, features,
         price_cents, discount_price_cents, currency, status, is_active, published_at, images, customizable_designs)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, 'EGP', 'approved', true, now(), '[]'::jsonb, '[]'::jsonb)
       ON CONFLICT (slug) DO UPDATE SET
         title = EXCLUDED.title, subtitle = EXCLUDED.subtitle, description = EXCLUDED.description,
         features = EXCLUDED.features, price_cents = EXCLUDED.price_cents,
         discount_price_cents = EXCLUDED.discount_price_cents, status = 'approved', is_active = true,
         published_at = COALESCE(products.published_at, now()), updated_at = now()`,
      [sellerId, storeId, categoryId, p.title, p.slug, p.subtitle, p.description, JSON.stringify(p.features), p.price, p.discount],
    );
  }

  await q(`UPDATE stores SET products_count = (SELECT count(*) FROM products WHERE store_id = $1 AND status = 'approved' AND is_active = true), updated_at = now() WHERE id = $1`, [storeId]);

  // ---- Default marketplace settings (15% platform commission) --------------
  const settings = {
    commissionPercent: 15,
    currency: "EGP",
    requireProductApproval: true,
    requireSellerApproval: true,
    minWithdrawalEgp: 100,
    supportWhatsapp: "",
    paymentInstructions:
      "حوّل قيمة الطلب عبر إنستاباي أو فودافون كاش إلى بيانات التحويل التي توفرها إدارة فرحة بعد الطلب (راجع واتساب الدعم إن لزم). ثم ارفع صورة الإيصال في صفحة الطلب. لا يُعتدّ بالإيصال كتأكيد نهائي حتى يراجعه المالك ويؤكده يدوياً.",
  };
  await q(
    `INSERT INTO platform_settings (key, value, updated_by, updated_at)
     VALUES ('marketplace_settings', $1::jsonb, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [JSON.stringify(settings), ownerId],
  );

  // ---- Real, usable coupons ------------------------------------------------
  await q(
    `INSERT INTO coupons (code, scope, seller_id, discount_type, discount_value, min_purchase_cents, max_discount_cents, usage_limit, per_user_limit, status, description, created_by)
     VALUES ('WELCOME15', 'platform', NULL, 'percent', 15, 0, 5000, 500, 1, 'active', 'كوبون ترحيبي لافتتاح سوق فرحة', $1)
     ON CONFLICT (code) DO NOTHING`,
    [ownerId],
  );
  await q(
    `INSERT INTO coupons (code, scope, seller_id, discount_type, discount_value, min_purchase_cents, usage_limit, per_user_limit, status, description)
     VALUES ('STORE10', 'seller', $1, 'percent', 10, 10000, 200, 1, 'active', 'خصم 10% من متجر فرحة الرسمي')
     ON CONFLICT (code) DO NOTHING`,
    [sellerId],
  );

  console.log("✅ Marketplace seed complete.");
  console.log("   Owner:  owner@farha.digital  / Farha@2026  -> /owner/marketplace");
  console.log("   Seller: seller@farha.digital / Farha@2026  -> /seller");
  console.log("   Buyer:  create a normal account at /signup then buy.");
  await client.end();
}

main().catch(async (error) => {
  console.error("Seed failed:", error);
  try {
    await client.end();
  } catch {}
  process.exit(1);
});
