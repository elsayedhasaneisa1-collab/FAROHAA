import {
  boolean,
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
  | "avatar";
export type MediaProvider = "supabase" | "catbox" | "external" | "legacy_local";
export type OrderStatus = "pending" | "paid" | "failed" | "cancelled" | "refunded";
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
    paidAt: timestamp("paid_at", { withTimezone: true }),
    // ---- Multi-vendor marketplace extension (additive, nullable/defaulted) ----
    source: text("source").notNull().default("gift"), // "gift" | "marketplace"
    sellerId: uuid("seller_id"),
    buyerName: text("buyer_name").notNull().default(""),
    buyerPhone: text("buyer_phone").notNull().default(""),
    couponId: uuid("coupon_id"),
    couponCode: text("coupon_code").notNull().default(""),
    paymentMethod: text("payment_method").notNull().default("manual"),
    paymentProofUrl: text("payment_proof_url").notNull().default(""),
    paymentProofNote: text("payment_proof_note").notNull().default(""),
    paymentReviewedBy: uuid("payment_reviewed_by"),
    paymentReviewedAt: timestamp("payment_reviewed_at", { withTimezone: true }),
    adminNote: text("admin_note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("orders_user_created_idx").on(table.userId, table.createdAt),
    index("orders_status_idx").on(table.status),
    index("orders_seller_idx").on(table.sellerId, table.createdAt),
    index("orders_source_idx").on(table.source, table.createdAt),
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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // ---- Multi-vendor marketplace extension (additive) ----
    sellerId: uuid("seller_id"),
    storeId: uuid("store_id"),
    productId: uuid("product_id"),
    productSlug: text("product_slug").notNull().default(""),
    customization: jsonb("customization").$type<Record<string, unknown>>().notNull().default({}),
    designSelection: jsonb("design_selection").$type<Record<string, unknown>>().notNull().default({}),
    deliveryStatus: text("delivery_status").notNull().default("pending"), // pending | preparing | delivered | cancelled
    deliveryNote: text("delivery_note").notNull().default(""),
    giftToken: text("gift_token").notNull().default(""),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    commissionRateBps: integer("commission_rate_bps").notNull().default(0),
    platformCommissionCents: integer("platform_commission_cents").notNull().default(0),
    sellerEarningsCents: integer("seller_earnings_cents").notNull().default(0),
  },
  (table) => [
    index("order_items_order_idx").on(table.orderId),
    index("order_items_seller_idx").on(table.sellerId, table.createdAt),
    index("order_items_product_idx").on(table.productId),
    index("order_items_delivery_idx").on(table.deliveryStatus),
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

// ===========================================================================
// FARHA DIGITAL — Multi-Vendor Marketplace schema (added 2026-12-11)
// Sellers / stores / products / wallets / withdrawals / coupons / reviews.
// All monetary values are integer piastres (cents) of EGP. Commission math
// lives ONLY on the server (src/lib/marketplace/*); clients never write
// wallet balances or commission columns directly.
// ===========================================================================

export type SellerStatus = "pending" | "approved" | "suspended" | "rejected";
export type ProductStatus = "draft" | "pending" | "approved" | "rejected" | "archived";
export type WithdrawalStatus = "pending" | "paid" | "rejected";
export type CouponScope = "platform" | "seller";
export type CouponDiscountType = "percent" | "fixed";
export type WalletTxnType =
  | "order_earning_pending"
  | "earning_settled"
  | "withdrawal_hold"
  | "withdrawal_paid"
  | "withdrawal_refund"
  | "manual_adjustment";

/** Marketplace product categories / occasions (مناسبات). */
export const productCategories = pgTable(
  "product_categories",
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
  (table) => [index("product_categories_active_sort_idx").on(table.isActive, table.sortOrder)],
);

/** A user's request to become a seller. Reviewed by the owner. */
export const sellerApplications = pgTable(
  "seller_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    storeName: text("store_name").notNull(),
    storeSlug: text("store_slug").notNull().default(""),
    storeDescription: text("store_description").notNull().default(""),
    logoUrl: text("logo_url").notNull().default(""),
    phone: text("phone").notNull().default(""),
    categoryId: uuid("category_id").references(() => productCategories.id, { onDelete: "set null" }),
    status: text("status").$type<SellerStatus>().notNull().default("pending"),
    reviewNote: text("review_note").notNull().default(""),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("seller_applications_user_idx").on(table.userId, table.createdAt),
    index("seller_applications_status_idx").on(table.status, table.createdAt),
  ],
);

/** Approved seller operational/financial identity (1:1 with a users row). */
export const sellers = pgTable(
  "sellers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    applicationId: uuid("application_id").references(() => sellerApplications.id, { onDelete: "set null" }),
    status: text("status").$type<SellerStatus>().notNull().default("pending"),
    displayName: text("display_name").notNull(),
    /** Per-seller commission override in basis points (1500 = 15%). Null = platform default. */
    commissionRateBps: integer("commission_rate_bps"),
    phone: text("phone").notNull().default(""),
    payoutMethod: text("payout_method").notNull().default("instapay"),
    payoutDetails: text("payout_details").notNull().default(""),
    payoutAccountName: text("payout_account_name").notNull().default(""),
    ratingAvg: integer("rating_avg").notNull().default(0), // scaled x100 (e.g. 4.5 => 450)
    reviewsCount: integer("reviews_count").notNull().default(0),
    totalSalesCents: integer("total_sales_cents").notNull().default(0),
    totalOrders: integer("total_orders").notNull().default(0),
    suspendedReason: text("suspended_reason").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sellers_status_idx").on(table.status)],
);

/** Independent public storefront per seller. */
export const stores = pgTable(
  "stores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sellerId: uuid("seller_id")
      .notNull()
      .unique()
      .references(() => sellers.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    tagline: text("tagline").notNull().default(""),
    description: text("description").notNull().default(""),
    logoUrl: text("logo_url").notNull().default(""),
    coverUrl: text("cover_url").notNull().default(""),
    categoryId: uuid("category_id").references(() => productCategories.id, { onDelete: "set null" }),
    theme: jsonb("theme").$type<Record<string, unknown>>().notNull().default({}),
    ratingAvg: integer("rating_avg").notNull().default(0),
    reviewsCount: integer("reviews_count").notNull().default(0),
    productsCount: integer("products_count").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("stores_active_slug_idx").on(table.isActive, table.slug)],
);

/** Digital gift products listed by sellers. Require owner approval before publish. */
export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "cascade" }),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => productCategories.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    subtitle: text("subtitle").notNull().default(""),
    description: text("description").notNull().default(""),
    features: jsonb("features").$type<string[]>().notNull().default([]),
    priceCents: integer("price_cents").notNull().default(0),
    /** Discount / offer price. 0 means no active discount. */
    discountPriceCents: integer("discount_price_cents").notNull().default(0),
    saleEndsAt: timestamp("sale_ends_at", { withTimezone: true }),
    currency: text("currency").notNull().default("EGP"),
    coverUrl: text("cover_url").notNull().default(""),
    images: jsonb("images").$type<string[]>().notNull().default([]),
    previewVideoUrl: text("preview_video_url").notNull().default(""),
    /** Interactive FARHA template used for live preview + buyer customization. */
    previewTemplateId: text("preview_template_id"),
    /** Customizable designs/templates the buyer can pick from. */
    customizableDesigns: jsonb("customizable_designs")
      .$type<Array<{ id: string; name: string; url: string }>>()
      .notNull().default([]),
    customizationSchema: jsonb("customization_schema").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").$type<ProductStatus>().notNull().default("pending"),
    rejectionReason: text("rejection_reason").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
    salesCount: integer("sales_count").notNull().default(0),
    ratingAvg: integer("rating_avg").notNull().default(0),
    reviewsCount: integer("reviews_count").notNull().default(0),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("products_seller_idx").on(table.sellerId, table.createdAt),
    index("products_store_idx").on(table.storeId),
    index("products_category_idx").on(table.categoryId),
    index("products_status_active_idx").on(table.status, table.isActive, table.createdAt),
    index("products_price_idx").on(table.priceCents),
  ],
);

/** One commission/earnings snapshot per marketplace order item (server-computed). */
export const commissions = pgTable(
  "commissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    orderItemId: uuid("order_item_id")
      .notNull()
      .unique()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "cascade" }),
    grossCents: integer("gross_cents").notNull(),
    commissionRateBps: integer("commission_rate_bps").notNull(),
    platformFeeCents: integer("platform_fee_cents").notNull(),
    sellerEarningsCents: integer("seller_earnings_cents").notNull(),
    status: text("status").notNull().default("recorded"), // recorded | settled | reversed
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("commissions_order_idx").on(table.orderId),
    index("commissions_seller_idx").on(table.sellerId, table.createdAt),
  ],
);

/** Seller financial wallet. Only server-side service functions may mutate it. */
export const sellerWallets = pgTable(
  "seller_wallets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sellerId: uuid("seller_id")
      .notNull()
      .unique()
      .references(() => sellers.id, { onDelete: "cascade" }),
    pendingCents: integer("pending_cents").notNull().default(0),
    availableCents: integer("available_cents").notNull().default(0),
    heldCents: integer("held_cents").notNull().default(0),
    withdrawnCents: integer("withdrawn_cents").notNull().default(0),
    totalEarnedCents: integer("total_earned_cents").notNull().default(0),
    totalCommissionCents: integer("total_commission_cents").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

/** Append-only financial ledger for every wallet movement. */
export const walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => sellerWallets.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "cascade" }),
    type: text("type").$type<WalletTxnType>().notNull(),
    direction: text("direction").notNull(), // credit | debit
    amountCents: integer("amount_cents").notNull(),
    balanceAvailableAfterCents: integer("balance_available_after_cents").notNull().default(0),
    balancePendingAfterCents: integer("balance_pending_after_cents").notNull().default(0),
    refType: text("ref_type").notNull().default(""),
    refId: text("ref_id").notNull().default(""),
    note: text("note").notNull().default(""),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("wallet_tx_wallet_idx").on(table.walletId, table.createdAt),
    index("wallet_tx_seller_idx").on(table.sellerId, table.createdAt),
    index("wallet_tx_type_idx").on(table.type),
  ],
);

/** Seller withdrawal requests, manually reviewed/paid by the owner. */
export const withdrawalRequests = pgTable(
  "withdrawal_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "cascade" }),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => sellerWallets.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    method: text("method").notNull().default("instapay"), // instapay | vodafone_cash | bank_transfer
    accountDetails: text("account_details").notNull().default(""),
    accountName: text("account_name").notNull().default(""),
    status: text("status").$type<WithdrawalStatus>().notNull().default("pending"),
    adminNote: text("admin_note").notNull().default(""),
    transferReference: text("transfer_reference").notNull().default(""),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("withdrawals_seller_idx").on(table.sellerId, table.createdAt),
    index("withdrawals_status_idx").on(table.status, table.createdAt),
  ],
);

/** Platform-wide or seller-scoped coupons. */
export const coupons = pgTable(
  "coupons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    scope: text("scope").$type<CouponScope>().notNull().default("platform"),
    sellerId: uuid("seller_id").references(() => sellers.id, { onDelete: "cascade" }),
    discountType: text("discount_type").$type<CouponDiscountType>().notNull().default("percent"),
    discountValue: integer("discount_value").notNull().default(0), // percent (0-100) or cents
    minPurchaseCents: integer("min_purchase_cents").notNull().default(0),
    maxDiscountCents: integer("max_discount_cents").notNull().default(0), // percent cap; 0 = no cap
    startsAt: timestamp("starts_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    usageLimit: integer("usage_limit"), // null = unlimited
    usedCount: integer("used_count").notNull().default(0),
    perUserLimit: integer("per_user_limit").notNull().default(1),
    productIds: jsonb("product_ids").$type<string[]>().notNull().default([]),
    categoryIds: jsonb("category_ids").$type<string[]>().notNull().default([]),
    description: text("description").notNull().default(""),
    status: text("status").notNull().default("active"), // active | disabled
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("coupons_seller_idx").on(table.sellerId),
    index("coupons_status_idx").on(table.status, table.expiresAt),
  ],
);

/** Records each coupon redemption at checkout (one row per order). */
export const couponUsages = pgTable(
  "coupon_usages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    couponId: uuid("coupon_id")
      .notNull()
      .references(() => coupons.id, { onDelete: "cascade" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id").references(() => sellers.id, { onDelete: "set null" }),
    discountCents: integer("discount_cents").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("coupon_usages_coupon_order_uq").on(table.couponId, table.orderId),
    index("coupon_usages_coupon_idx").on(table.couponId),
    index("coupon_usages_user_idx").on(table.userId, table.couponId),
  ],
);

/** Verified-purchase product reviews (one per marketplace order item). */
export const productReviews = pgTable(
  "product_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "cascade" }),
    orderItemId: uuid("order_item_id")
      .notNull()
      .unique()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    title: text("title").notNull().default(""),
    comment: text("comment").notNull().default(""),
    sellerReply: text("seller_reply").notNull().default(""),
    sellerRepliedAt: timestamp("seller_replied_at", { withTimezone: true }),
    isVisible: boolean("is_visible").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("product_reviews_product_idx").on(table.productId, table.createdAt),
    index("product_reviews_seller_idx").on(table.sellerId, table.createdAt),
    index("product_reviews_user_idx").on(table.userId),
  ],
);

export type ProductCategory = typeof productCategories.$inferSelect;
export type SellerApplication = typeof sellerApplications.$inferSelect;
export type Seller = typeof sellers.$inferSelect;
export type Store = typeof stores.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Commission = typeof commissions.$inferSelect;
export type SellerWallet = typeof sellerWallets.$inferSelect;
export type WalletTransaction = typeof walletTransactions.$inferSelect;
export type WithdrawalRequest = typeof withdrawalRequests.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type CouponUsage = typeof couponUsages.$inferSelect;
export type ProductReview = typeof productReviews.$inferSelect;
