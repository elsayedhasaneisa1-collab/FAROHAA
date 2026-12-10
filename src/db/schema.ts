import {
  boolean,
  numeric,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { GiftConfig } from "@/lib/templates";

export type UserRole = "user" | "merchant" | "admin" | "owner";
export type GiftStatus = "draft" | "published" | "archived";
export type MediaPurpose =
  | "gift_photo"
  | "memory_photo"
  | "customization_photo"
  | "template_cover"
  | "library_asset"
  | "avatar"
  | "product_image"
  | "design_file"
  | "payment_proof";
export type MediaProvider = "supabase" | "catbox" | "external" | "legacy_local";
export type OrderStatus = "pending" | "under_review" | "paid" | "completed" | "failed" | "cancelled" | "refunded";
export type LicenseType = "personal" | "commercial" | "enterprise";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authUserId: uuid("auth_user_id").unique(),
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    passwordHash: text("password_hash"),
    role: text("role").$type<UserRole>().notNull().default("user"),
    avatarUrl: text("avatar_url").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("users_role_idx").on(table.role)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("sessions_user_idx").on(table.userId),
    index("sessions_expires_idx").on(table.expiresAt),
  ],
);

export const templateCategories = pgTable(
  "template_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    nameAr: text("name_ar").notNull(),
    description: text("description").notNull().default(""),
    icon: text("icon").notNull().default("🎁"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("template_categories_active_sort_idx").on(table.isActive, table.sortOrder)],
);

export const commercialLibraries = pgTable(
  "commercial_libraries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    coverImageUrl: text("cover_image_url").notNull().default(""),
    licenseType: text("license_type").$type<LicenseType>().notNull().default("commercial"),
    priceCents: integer("price_cents").notNull().default(0),
    currency: text("currency").notNull().default("EGP"),
    isPublic: boolean("is_public").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("commercial_libraries_owner_idx").on(table.ownerId),
    index("commercial_libraries_public_idx").on(table.isPublic, table.isActive),
  ],
);

export const templates = pgTable(
  "templates",
  {
    id: text("id").primaryKey(),
    categoryId: uuid("category_id").references(() => templateCategories.id, { onDelete: "set null" }),
    libraryId: uuid("library_id").references(() => commercialLibraries.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    tagline: text("tagline").notNull().default(""),
    description: text("description").notNull().default(""),
    emoji: text("emoji").notNull().default("🎁"),
    occasion: text("occasion").notNull().default("مفاجأة"),
    defaultEffect: text("default_effect").notNull().default("confetti"),
    coverImageUrl: text("cover_image_url").notNull().default(""),
    pageBg: text("page_bg").notNull().default(""),
    primaryColor: text("primary_color").notNull().default("#FF5A36"),
    accentColor: text("accent_color").notNull().default("#D9FF4F"),
    softColor: text("soft_color").notNull().default("#FFFFFF"),
    closedCta: text("closed_cta").notNull().default("افتح هديتك"),
    stageHint: text("stage_hint").notNull().default("دوس على الهدية"),
    features: jsonb("features").$type<string[]>().notNull().default([]),
    defaultConfig: jsonb("default_config").$type<GiftConfig>().notNull().default({}),
    isFree: boolean("is_free").notNull().default(true),
    priceCents: integer("price_cents").notNull().default(0),
    currency: text("currency").notNull().default("EGP"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("templates_category_idx").on(table.categoryId),
    index("templates_library_idx").on(table.libraryId),
    index("templates_active_sort_idx").on(table.isActive, table.sortOrder),
  ],
);

export const libraryItems = pgTable(
  "library_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    libraryId: uuid("library_id")
      .notNull()
      .references(() => commercialLibraries.id, { onDelete: "cascade" }),
    templateId: text("template_id").references(() => templates.id, { onDelete: "set null" }),
    itemType: text("item_type").notNull().default("image"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    assetUrl: text("asset_url").notNull().default(""),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("library_items_library_idx").on(table.libraryId, table.sortOrder)],
);

export const gifts = pgTable(
  "gifts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    libraryId: uuid("library_id").references(() => commercialLibraries.id, { onDelete: "set null" }),
    token: text("token").notNull().unique(),
    template: text("template").notNull().default("christmas"),
    config: jsonb("config").$type<GiftConfig>(),
    recipientName: text("recipient_name").notNull(),
    senderName: text("sender_name").notNull(),
    occasion: text("occasion").notNull(),
    message: text("message").notNull(),
    surpriseUrl: text("surprise_url").notNull().default(""),
    effect: text("effect").notNull().default("confetti"),
    status: text("status").$type<GiftStatus>().notNull().default("published"),
    unlockAt: timestamp("unlock_at", { withTimezone: true }),
    reaction: text("reaction").notNull().default(""),
    reply: text("reply").notNull().default(""),
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("gifts_user_idx").on(table.userId, table.createdAt),
    index("gifts_template_idx").on(table.template),
    index("gifts_status_idx").on(table.status),
  ],
);

export const giftLinks = pgTable(
  "gift_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    giftId: uuid("gift_id")
      .notNull()
      .references(() => gifts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    customSlug: text("custom_slug").unique(),
    isActive: boolean("is_active").notNull().default(true),
    openCount: integer("open_count").notNull().default(0),
    lastOpenedAt: timestamp("last_opened_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("gift_links_gift_idx").on(table.giftId),
    index("gift_links_user_idx").on(table.userId, table.createdAt),
  ],
);

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    giftId: uuid("gift_id").references(() => gifts.id, { onDelete: "set null" }),
    libraryId: uuid("library_id").references(() => commercialLibraries.id, { onDelete: "set null" }),
    provider: text("provider").$type<MediaProvider>().notNull().default("supabase"),
    providerFileKey: text("provider_file_key").notNull().default(""),
    url: text("url").notNull(),
    sha256Hash: text("sha256_hash").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    originalName: text("original_name").notNull().default(""),
    purpose: text("purpose").$type<MediaPurpose>().notNull().default("gift_photo"),
    status: text("status").$type<"active" | "deleted">().notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("media_assets_user_hash_uidx").on(table.userId, table.sha256Hash),
    index("media_assets_user_created_idx").on(table.userId, table.createdAt),
    index("media_assets_gift_idx").on(table.giftId),
    index("media_assets_library_idx").on(table.libraryId),
    index("media_assets_file_key_idx").on(table.providerFileKey),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderNumber: text("order_number").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: text("status").$type<OrderStatus>().notNull().default("pending"),
    subtotalCents: integer("subtotal_cents").notNull().default(0),
    discountCents: integer("discount_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull().default(0),
    currency: text("currency").notNull().default("EGP"),
    paymentProvider: text("payment_provider").notNull().default(""),
    paymentReference: text("payment_reference").notNull().default(""),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    // Marketplace extensions (nullable / defaulted to preserve existing rows).
    couponId: uuid("coupon_id"),
    couponCode: text("coupon_code").notNull().default(""),
    paymentProofUrl: text("payment_proof_url").notNull().default(""),
    paymentSubmittedAt: timestamp("payment_submitted_at", { withTimezone: true }),
    buyerNote: text("buyer_note").notNull().default(""),
    adminNote: text("admin_note").notNull().default(""),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    downloadCount: integer("download_count").notNull().default(0),
    buyerId: uuid("buyer_id"),
    productId: uuid("product_id"),
    pricePaid: numeric("price_paid", { precision: 12, scale: 2 }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("orders_user_created_idx").on(table.userId, table.createdAt),
    index("orders_status_idx").on(table.status),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    itemType: text("item_type").notNull(),
    templateId: text("template_id").references(() => templates.id, { onDelete: "set null" }),
    libraryId: uuid("library_id").references(() => commercialLibraries.id, { onDelete: "set null" }),
    giftId: uuid("gift_id").references(() => gifts.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    quantity: integer("quantity").notNull().default(1),
    unitPriceCents: integer("unit_price_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull().default(0),
    // Marketplace extensions.
    productId: uuid("product_id"),
    sellerId: uuid("seller_id"),
    storeId: uuid("store_id"),
    discountCents: integer("discount_cents").notNull().default(0),
    paidCents: integer("paid_cents").notNull().default(0),
    commissionRateBps: integer("commission_rate_bps").notNull().default(0),
    platformFeeCents: integer("platform_fee_cents").notNull().default(0),
    sellerNetCents: integer("seller_net_cents").notNull().default(0),
    customization: jsonb("customization").$type<Record<string, unknown>>().notNull().default({}),
    fulfillmentStatus: text("fulfillment_status").$type<"pending" | "delivered">().notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("order_items_order_idx").on(table.orderId),
    index("order_items_seller_idx").on(table.sellerId, table.createdAt),
    index("order_items_product_idx").on(table.productId),
  ],
);

export const userEntitlements = pgTable(
  "user_entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    entitlementType: text("entitlement_type").$type<"template" | "commercial_library">().notNull(),
    templateId: text("template_id").references(() => templates.id, { onDelete: "cascade" }),
    libraryId: uuid("library_id").references(() => commercialLibraries.id, { onDelete: "cascade" }),
    licenseType: text("license_type").$type<LicenseType>().notNull().default("personal"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("user_entitlements_user_idx").on(table.userId)],
);

export type User = typeof users.$inferSelect;
export type Gift = typeof gifts.$inferSelect;
export type GiftLink = typeof giftLinks.$inferSelect;
export type MediaAsset = typeof mediaAssets.$inferSelect;
export type TemplateRecord = typeof templates.$inferSelect;
export type TemplateCategory = typeof templateCategories.$inferSelect;
export type CommercialLibrary = typeof commercialLibraries.$inferSelect;
export type LibraryItem = typeof libraryItems.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type UserEntitlement = typeof userEntitlements.$inferSelect;

// ---------------------------------------------------------------------------
// Owner dashboard: audit trail + platform settings (added for FAROHAA owner).
// ---------------------------------------------------------------------------

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull().default(""),
    entityId: text("entity_id").notNull().default(""),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    ip: text("ip").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_logs_actor_idx").on(table.actorId, table.createdAt),
    index("audit_logs_action_idx").on(table.action, table.createdAt),
  ],
);

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull().default({}),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AuditLog = typeof auditLogs.$inferSelect;
export type PlatformSetting = typeof platformSettings.$inferSelect;

// ---------------------------------------------------------------------------
// Multi-vendor marketplace (sellers, stores, products, finance, coupons).
// All money values are integer cents (piasters). Commission rates are basis
// points (1500 = 15%). Balances are ONLY mutated by server code in transactions.
// ---------------------------------------------------------------------------

export type ApplicationStatus = "pending" | "approved" | "rejected";
export type SellerStatus = "active" | "suspended";
export type ProductStatus = "draft" | "pending" | "approved" | "rejected" | "paused";
export type CommissionStatus = "pending" | "available" | "reversed";
export type WithdrawalStatus = "pending" | "approved" | "paid" | "rejected";
export type WalletBucket = "pending" | "available" | "reserved" | "withdrawn";
export type CouponScope = "platform" | "seller";
export type DiscountType = "percent" | "fixed";

export const productCategories = pgTable(
  "product_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    nameAr: text("name_ar").notNull(),
    icon: text("icon").notNull().default("🎁"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("product_categories_active_idx").on(table.isActive, table.sortOrder)],
);

export const sellerApplications = pgTable(
  "seller_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    storeName: text("store_name").notNull(),
    storeSlug: text("store_slug").notNull(),
    phone: text("phone").notNull().default(""),
    description: text("description").notNull().default(""),
    portfolioUrl: text("portfolio_url").notNull().default(""),
    status: text("status").$type<ApplicationStatus>().notNull().default("pending"),
    reviewNote: text("review_note").notNull().default(""),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("seller_applications_user_idx").on(table.userId, table.createdAt),
    index("seller_applications_status_idx").on(table.status, table.createdAt),
  ],
);

export const sellers = pgTable(
  "sellers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().unique().references(() => users.id, { onDelete: "restrict" }),
    applicationId: uuid("application_id").references(() => sellerApplications.id, { onDelete: "set null" }),
    status: text("status").$type<SellerStatus>().notNull().default("active"),
    /** NULL = use the platform default commission. */
    commissionRateBps: integer("commission_rate_bps"),
    payoutMethod: text("payout_method").notNull().default(""),
    payoutDetails: text("payout_details").notNull().default(""),
    suspendedReason: text("suspended_reason").notNull().default(""),
    approvedAt: timestamp("approved_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sellers_status_idx").on(table.status)],
);

export const stores = pgTable(
  "stores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sellerId: uuid("seller_id").notNull().unique().references(() => sellers.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    logoUrl: text("logo_url").notNull().default(""),
    bannerUrl: text("banner_url").notNull().default(""),
    description: text("description").notNull().default(""),
    status: text("status").$type<SellerStatus>().notNull().default("active"),
    ratingAvg: integer("rating_avg_x100").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("stores_status_idx").on(table.status)],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sellerId: uuid("seller_id").notNull().references(() => sellers.id, { onDelete: "cascade" }),
    storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => productCategories.id, { onDelete: "set null" }),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    occasion: text("occasion").notNull().default("مناسبة خاصة"),
    features: jsonb("features").$type<string[]>().notNull().default([]),
    images: jsonb("images").$type<string[]>().notNull().default([]),
    designFiles: jsonb("design_files").$type<string[]>().notNull().default([]),
    previewVideoUrl: text("preview_video_url").notNull().default(""),
    /** Built-in interactive template the buyer customizes (see src/lib/templates.ts). */
    baseTemplate: text("base_template").notNull().default("royal"),
    priceCents: integer("price_cents").notNull(),
    salePriceCents: integer("sale_price_cents"),
    saleStartsAt: timestamp("sale_starts_at", { withTimezone: true }),
    saleEndsAt: timestamp("sale_ends_at", { withTimezone: true }),
    currency: text("currency").notNull().default("EGP"),
    status: text("status").$type<ProductStatus>().notNull().default("pending"),
    rejectionReason: text("rejection_reason").notNull().default(""),
    shopId: uuid("shop_id"),
    isActive: boolean("is_active").notNull().default(true),
    isOneTime: boolean("is_one_time").notNull().default(false),
    downloadFileUrl: text("download_file_url").notNull().default(""),
    downloadLimit: integer("download_limit").notNull().default(5),
    salesCount: integer("sales_count").notNull().default(0),
    ratingAvg: integer("rating_avg_x100").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("products_seller_idx").on(table.sellerId, table.createdAt),
    index("products_store_idx").on(table.storeId),
    index("products_status_idx").on(table.status, table.createdAt),
    index("products_category_idx").on(table.categoryId),
    index("products_occasion_idx").on(table.occasion),
  ],
);

export const commissions = pgTable(
  "commissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderItemId: uuid("order_item_id").notNull().unique().references(() => orderItems.id, { onDelete: "restrict" }),
    orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "restrict" }),
    sellerId: uuid("seller_id").notNull().references(() => sellers.id, { onDelete: "restrict" }),
    grossCents: integer("gross_cents").notNull(),
    discountCents: integer("discount_cents").notNull().default(0),
    paidCents: integer("paid_cents").notNull(),
    rateBps: integer("rate_bps").notNull(),
    platformFeeCents: integer("platform_fee_cents").notNull(),
    sellerEarningCents: integer("seller_earning_cents").notNull(),
    status: text("status").$type<CommissionStatus>().notNull().default("pending"),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull(),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("commissions_seller_idx").on(table.sellerId, table.createdAt),
    index("commissions_status_idx").on(table.status, table.availableAt),
    index("commissions_order_idx").on(table.orderId),
  ],
);

export const sellerWallets = pgTable("seller_wallets", {
  sellerId: uuid("seller_id").primaryKey().references(() => sellers.id, { onDelete: "restrict" }),
  pendingCents: integer("pending_cents").notNull().default(0),
  availableCents: integer("available_cents").notNull().default(0),
  reservedCents: integer("reserved_cents").notNull().default(0),
  withdrawnCents: integer("withdrawn_cents").notNull().default(0),
  lifetimeEarningsCents: integer("lifetime_earnings_cents").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Seller-side ledger (renamed: the customer ledger now owns `wallet_transactions`). */
export const sellerWalletTransactions = pgTable(
  "seller_wallet_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sellerId: uuid("seller_id").notNull().references(() => sellers.id, { onDelete: "restrict" }),
    type: text("type").notNull(),
    bucket: text("bucket").$type<WalletBucket>().notNull(),
    amountCents: integer("amount_cents").notNull(),
    balanceAfterCents: integer("balance_after_cents").notNull(),
    referenceType: text("reference_type").notNull().default(""),
    referenceId: text("reference_id").notNull().default(""),
    note: text("note").notNull().default(""),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("wallet_transactions_seller_idx").on(table.sellerId, table.createdAt),
    index("wallet_transactions_ref_idx").on(table.referenceType, table.referenceId),
  ],
);

export const withdrawalRequests = pgTable(
  "withdrawal_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sellerId: uuid("seller_id").notNull().references(() => sellers.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    method: text("method").notNull(),
    details: text("details").notNull(),
    status: text("status").$type<WithdrawalStatus>().notNull().default("pending"),
    adminNote: text("admin_note").notNull().default(""),
    transferReference: text("transfer_reference").notNull().default(""),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    downloadCount: integer("download_count").notNull().default(0),
    buyerId: uuid("buyer_id"),
    productId: uuid("product_id"),
    pricePaid: numeric("price_paid", { precision: 12, scale: 2 }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("withdrawal_requests_seller_idx").on(table.sellerId, table.createdAt),
    index("withdrawal_requests_status_idx").on(table.status, table.createdAt),
  ],
);

export const coupons = pgTable(
  "coupons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    scope: text("scope").$type<CouponScope>().notNull().default("platform"),
    sellerId: uuid("seller_id").references(() => sellers.id, { onDelete: "cascade" }),
    discountType: text("discount_type").$type<DiscountType>().notNull().default("percent"),
    /** percent: 1..100, fixed: cents */
    value: integer("value").notNull(),
    minOrderCents: integer("min_order_cents").notNull().default(0),
    maxDiscountCents: integer("max_discount_cents"),
    productIds: jsonb("product_ids").$type<string[]>().notNull().default([]),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    maxUses: integer("max_uses"),
    maxUsesPerUser: integer("max_uses_per_user").notNull().default(1),
    usedCount: integer("used_count").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("coupons_seller_idx").on(table.sellerId),
    index("coupons_active_idx").on(table.isActive, table.expiresAt),
  ],
);

export const couponUsages = pgTable(
  "coupon_usages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    couponId: uuid("coupon_id").notNull().references(() => coupons.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    discountCents: integer("discount_cents").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("coupon_usages_coupon_order_uidx").on(table.couponId, table.orderId),
    index("coupon_usages_user_idx").on(table.couponId, table.userId),
  ],
);

export const productReviews = pgTable(
  "product_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id").notNull().references(() => sellers.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    orderItemId: uuid("order_item_id").notNull().unique().references(() => orderItems.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull().default(""),
    isVisible: boolean("is_visible").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("product_reviews_product_idx").on(table.productId, table.createdAt),
    index("product_reviews_seller_idx").on(table.sellerId),
  ],
);

export type ProductCategory = typeof productCategories.$inferSelect;
export type SellerApplication = typeof sellerApplications.$inferSelect;
export type Seller = typeof sellers.$inferSelect;
export type Store = typeof stores.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Commission = typeof commissions.$inferSelect;
export type SellerWallet = typeof sellerWallets.$inferSelect;
export type SellerWalletTransaction = typeof sellerWalletTransactions.$inferSelect;
export type WithdrawalRequest = typeof withdrawalRequests.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type CouponUsage = typeof couponUsages.$inferSelect;
export type ProductReview = typeof productReviews.$inferSelect;

// ---------------------------------------------------------------------------
// Wallet / library security layer (see supabase/migrations/20261220_*).
// These rows are written ONLY by SECURITY DEFINER SQL functions or the admin
// RPCs; the app is read-only against them.
// ---------------------------------------------------------------------------
export type AppRole = "admin" | "seller" | "customer";
export type WalletTxType = "topup" | "purchase" | "refund" | "adjustment";
export type TopupMethod = "vodafone_cash" | "instapay" | "bank_transfer";
export type TopupStatus = "pending" | "approved" | "rejected";

export const userRoles = pgTable("user_roles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").$type<AppRole>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const wallets = pgTable("wallets", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  balance: numeric("balance", { precision: 12, scale: 2 }).notNull().default("0"),
  version: integer("version").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customerWalletTransactions = pgTable(
  "wallet_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    type: text("type").$type<WalletTxType>().notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    balanceAfter: numeric("balance_after", { precision: 12, scale: 2 }).notNull(),
    reference: text("reference").notNull(),
    idempotencyKey: text("idempotency_key"),
    note: text("note").notNull().default(""),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("wallet_transactions_user_created_idx").on(table.userId, table.createdAt)],
);

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id"),
  action: text("action").notNull(),
  targetType: text("target_type").notNull().default(""),
  targetId: text("target_id").notNull().default(""),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appConfig = pgTable("config", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull().default({}),
  description: text("description").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const shops = pgTable(
  "shops",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    slug: text("slug").unique(),
    status: text("status").$type<"pending" | "approved" | "suspended">().notNull().default("pending"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("shops_status_idx").on(table.status)],
);

export const sellerEarnings = pgTable("seller_earnings", {
  id: uuid("id").primaryKey().defaultRandom(),
  shopId: uuid("shop_id").notNull().references(() => shops.id, { onDelete: "restrict" }),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "restrict" }),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const topupRequests = pgTable(
  "topup_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    method: text("method").$type<TopupMethod>().notNull(),
    payerReference: text("payer_reference").notNull(),
    proofUrl: text("proof_url").notNull().default(""),
    status: text("status").$type<TopupStatus>().notNull().default("pending"),
    note: text("note").notNull().default(""),
    walletTransactionId: uuid("wallet_transaction_id"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("topup_requests_status_idx").on(table.status, table.createdAt)],
);

export const downloadEvents = pgTable("download_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id").notNull(),
  userId: uuid("user_id").notNull(),
  productId: uuid("product_id"),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const walletIncidents = pgTable("wallet_incidents", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  ledgerSum: numeric("ledger_sum", { precision: 12, scale: 2 }).notNull(),
  balance: numeric("balance", { precision: 12, scale: 2 }).notNull(),
  difference: numeric("difference", { precision: 12, scale: 2 }).notNull(),
  resolved: boolean("resolved").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AppWallet = typeof wallets.$inferSelect;
export type CustomerWalletTransaction = typeof customerWalletTransactions.$inferSelect;
export type TopupRequest = typeof topupRequests.$inferSelect;
export type Shop = typeof shops.$inferSelect;
