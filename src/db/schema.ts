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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("order_items_order_idx").on(table.orderId)],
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
