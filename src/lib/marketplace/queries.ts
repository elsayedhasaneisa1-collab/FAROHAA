import { and, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  commissions,
  couponUsages,
  coupons,
  orderItems,
  orders,
  productCategories,
  productReviews,
  products,
  sellerApplications,
  sellerWallets,
  sellers,
  stores,
  walletTransactions,
  withdrawalRequests,
  users,
} from "@/db/schema";

// =============================================================================
// Read models for the marketplace. All seller-scoped reads take the seller id
// derived from the session in the page/action layer — never from the client.
// =============================================================================

export async function getActiveCategories() {
  return db
    .select()
    .from(productCategories)
    .where(eq(productCategories.isActive, true))
    .orderBy(productCategories.sortOrder, productCategories.nameAr);
}

export type CatalogFilters = {
  q?: string;
  category?: string; // category slug
  minCents?: number;
  maxCents?: number;
  sort?: "newest" | "popular" | "price_asc" | "price_desc" | "rating";
  sellerId?: string;
  storeId?: string;
  limit?: number;
};

function effectivePriceSql() {
  return sql`LEAST(
    ${products.priceCents},
    CASE WHEN ${products.discountPriceCents} > 0 THEN ${products.discountPriceCents} ELSE ${products.priceCents} END
  )`;
}

export async function getCatalogProducts(filters: CatalogFilters = {}) {
  const conditions: SQL[] = [
    eq(products.status, "approved"),
    eq(products.isActive, true),
    eq(stores.isActive, true),
    eq(sellers.status, "approved"),
  ];

  if (filters.sellerId) conditions.push(eq(products.sellerId, filters.sellerId));
  if (filters.storeId) conditions.push(eq(products.storeId, filters.storeId));
  if (filters.category) conditions.push(eq(productCategories.slug, filters.category));
  if (filters.q && filters.q.trim()) {
    const term = `%${filters.q.trim().slice(0, 80)}%`;
    conditions.push(
      or(
        ilike(products.title, term),
        ilike(products.subtitle, term),
        ilike(products.description, term),
        ilike(stores.name, term),
      )!,
    );
  }
  if (typeof filters.minCents === "number" && filters.minCents > 0) {
    conditions.push(sql`${effectivePriceSql()} >= ${filters.minCents}`);
  }
  if (typeof filters.maxCents === "number" && filters.maxCents > 0) {
    conditions.push(sql`${effectivePriceSql()} <= ${filters.maxCents}`);
  }

  const orderBy = (() => {
    switch (filters.sort) {
      case "popular":
        return [desc(products.salesCount), desc(products.createdAt)];
      case "price_asc":
        return [sql`${effectivePriceSql()} ASC`];
      case "price_desc":
        return [sql`${effectivePriceSql()} DESC`];
      case "rating":
        return [desc(products.ratingAvg), desc(products.reviewsCount)];
      case "newest":
      default:
        return [desc(products.publishedAt), desc(products.createdAt)];
    }
  })();

  return db
    .select({ product: products, store: stores, category: productCategories })
    .from(products)
    .innerJoin(stores, eq(products.storeId, stores.id))
    .innerJoin(sellers, eq(products.sellerId, sellers.id))
    .leftJoin(productCategories, eq(products.categoryId, productCategories.id))
    .where(and(...conditions))
    .orderBy(...orderBy)
    .limit(filters.limit ?? 60);
}

export async function getProductBySlug(slug: string) {
  const [row] = await db
    .select({ product: products, store: stores, seller: sellers, category: productCategories })
    .from(products)
    .innerJoin(stores, eq(products.storeId, stores.id))
    .innerJoin(sellers, eq(products.sellerId, sellers.id))
    .leftJoin(productCategories, eq(products.categoryId, productCategories.id))
    .where(eq(products.slug, slug))
    .limit(1);
  return row ?? null;
}

export async function getStoreBySlug(slug: string) {
  const [row] = await db
    .select({ store: stores, seller: sellers, category: productCategories })
    .from(stores)
    .innerJoin(sellers, eq(stores.sellerId, sellers.id))
    .leftJoin(productCategories, eq(stores.categoryId, productCategories.id))
    .where(eq(stores.slug, slug))
    .limit(1);
  return row ?? null;
}

export async function getProductReviews(productId: string, limit = 50) {
  return db
    .select({ review: productReviews, userName: users.name, userAvatar: users.avatarUrl })
    .from(productReviews)
    .innerJoin(users, eq(productReviews.userId, users.id))
    .where(and(eq(productReviews.productId, productId), eq(productReviews.isVisible, true)))
    .orderBy(desc(productReviews.createdAt))
    .limit(limit);
}

// ---------------------------------------------------------------------------
// Buyer account
// ---------------------------------------------------------------------------

export async function getMarketplaceOrderForUser(orderId: string, userId: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId), eq(orders.source, "marketplace")))
    .limit(1);
  if (!order) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  const itemIds = items.map((i) => i.id);
  const reviews = itemIds.length
    ? await db.select().from(productReviews).where(inArray(productReviews.orderItemId, itemIds))
    : [];
  return { order, items, reviews };
}

export async function getMarketplaceOrdersForUser(userId: string) {
  const rows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.userId, userId), eq(orders.source, "marketplace")))
    .orderBy(desc(orders.createdAt))
    .limit(100);
  if (rows.length === 0) return [];
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, rows.map((o) => o.id)));
  return rows.map((order) => ({ order, items: items.filter((i) => i.orderId === order.id) }));
}

// ---------------------------------------------------------------------------
// Seller workspace
// ---------------------------------------------------------------------------

export async function getSellerProducts(sellerId: string) {
  return db
    .select({ product: products, categoryName: productCategories.nameAr })
    .from(products)
    .leftJoin(productCategories, eq(products.categoryId, productCategories.id))
    .where(eq(products.sellerId, sellerId))
    .orderBy(desc(products.createdAt))
    .limit(200);
}

export async function getSellerOrders(sellerId: string) {
  const sellerOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.sellerId, sellerId))
    .orderBy(desc(orders.createdAt))
    .limit(200);
  if (sellerOrders.length === 0) return [];
  const items = await db
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.sellerId, sellerId), inArray(orderItems.orderId, sellerOrders.map((o) => o.id))));
  return sellerOrders.map((order) => ({ order, items: items.filter((i) => i.orderId === order.id) }));
}

export async function getSellerWallet(sellerId: string) {
  const [wallet] = await db.select().from(sellerWallets).where(eq(sellerWallets.sellerId, sellerId)).limit(1);
  return wallet ?? null;
}

export async function getSellerTransactions(sellerId: string, limit = 80) {
  return db
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.sellerId, sellerId))
    .orderBy(desc(walletTransactions.createdAt))
    .limit(limit);
}

export async function getSellerWithdrawals(sellerId: string) {
  return db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.sellerId, sellerId))
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(100);
}

export async function getSellerCoupons(sellerId: string) {
  return db.select().from(coupons).where(eq(coupons.sellerId, sellerId)).orderBy(desc(coupons.createdAt)).limit(100);
}

export async function getSellerReviews(sellerId: string) {
  return db
    .select({ review: productReviews, userName: users.name, productTitle: products.title, productSlug: products.slug })
    .from(productReviews)
    .innerJoin(users, eq(productReviews.userId, users.id))
    .innerJoin(products, eq(productReviews.productId, products.id))
    .where(eq(productReviews.sellerId, sellerId))
    .orderBy(desc(productReviews.createdAt))
    .limit(100);
}

export async function getSellerApplication(userId: string) {
  const [app] = await db
    .select()
    .from(sellerApplications)
    .where(eq(sellerApplications.userId, userId))
    .orderBy(desc(sellerApplications.createdAt))
    .limit(1);
  return app ?? null;
}

// ---------------------------------------------------------------------------
// Owner marketplace overview stats
// ---------------------------------------------------------------------------

export async function getAdminMarketplaceStats() {
  const result = await db.execute(sql`
    SELECT
      (SELECT count(*) FROM ${sellers})::int AS sellers_total,
      (SELECT count(*) FROM ${sellers} WHERE status = 'pending')::int AS sellers_pending,
      (SELECT count(*) FROM ${sellers} WHERE status = 'approved')::int AS sellers_approved,
      (SELECT count(*) FROM ${sellers} WHERE status = 'suspended')::int AS sellers_suspended,
      (SELECT count(*) FROM ${sellerApplications} WHERE status = 'pending')::int AS applications_pending,
      (SELECT count(*) FROM ${products})::int AS products_total,
      (SELECT count(*) FROM ${products} WHERE status = 'pending')::int AS products_pending,
      (SELECT count(*) FROM ${products} WHERE status = 'approved')::int AS products_approved,
      (SELECT count(*) FROM ${products} WHERE status = 'rejected')::int AS products_rejected,
      (SELECT count(*) FROM ${orders} WHERE source = 'marketplace')::int AS orders_total,
      (SELECT count(*) FROM ${orders} WHERE source = 'marketplace' AND status = 'pending')::int AS orders_pending_payment,
      (SELECT count(*) FROM ${orders} WHERE source = 'marketplace' AND status = 'paid')::int AS orders_paid,
      COALESCE((SELECT sum(total_cents) FROM ${orders} WHERE source = 'marketplace' AND status = 'paid'), 0)::bigint AS gmv_cents,
      COALESCE((SELECT sum(platform_fee_cents) FROM ${commissions}), 0)::bigint AS commission_cents,
      (SELECT count(*) FROM ${withdrawalRequests} WHERE status = 'pending')::int AS withdrawals_pending,
      COALESCE((SELECT sum(amount_cents) FROM ${withdrawalRequests} WHERE status = 'pending'), 0)::bigint AS withdrawals_pending_cents,
      (SELECT count(*) FROM ${coupons})::int AS coupons_total,
      (SELECT count(*) FROM ${productReviews})::int AS reviews_total
  `);
  const row = ((result as unknown as { rows?: Record<string, unknown>[] }).rows ?? [])[0] ?? {};
  return {
    sellersTotal: Number(row.sellers_total ?? 0),
    sellersPending: Number(row.sellers_pending ?? 0),
    sellersApproved: Number(row.sellers_approved ?? 0),
    sellersSuspended: Number(row.sellers_suspended ?? 0),
    applicationsPending: Number(row.applications_pending ?? 0),
    productsTotal: Number(row.products_total ?? 0),
    productsPending: Number(row.products_pending ?? 0),
    productsApproved: Number(row.products_approved ?? 0),
    productsRejected: Number(row.products_rejected ?? 0),
    ordersTotal: Number(row.orders_total ?? 0),
    ordersPendingPayment: Number(row.orders_pending_payment ?? 0),
    ordersPaid: Number(row.orders_paid ?? 0),
    gmvCents: Number(row.gmv_cents ?? 0),
    commissionCents: Number(row.commission_cents ?? 0),
    withdrawalsPending: Number(row.withdrawals_pending ?? 0),
    withdrawalsPendingCents: Number(row.withdrawals_pending_cents ?? 0),
    couponsTotal: Number(row.coupons_total ?? 0),
    reviewsTotal: Number(row.reviews_total ?? 0),
  };
}

export async function getAdminMarketplaceOrders(limit = 120) {
  return db
    .select({ order: orders, buyerName: users.name, buyerEmail: users.email, storeName: stores.name })
    .from(orders)
    .leftJoin(users, eq(orders.userId, users.id))
    .leftJoin(stores, eq(orders.sellerId, stores.sellerId))
    .where(eq(orders.source, "marketplace"))
    .orderBy(desc(orders.createdAt))
    .limit(limit);
}

export async function getAdminWithdrawals(status?: string) {
  const conditions: SQL[] = [];
  if (status) conditions.push(eq(withdrawalRequests.status, status as "pending" | "paid" | "rejected"));
  return db
    .select({ request: withdrawalRequests, sellerName: sellers.displayName, storeSlug: stores.slug, userId: sellers.userId })
    .from(withdrawalRequests)
    .innerJoin(sellers, eq(withdrawalRequests.sellerId, sellers.id))
    .leftJoin(stores, eq(stores.sellerId, sellers.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(200);
}

export async function getAdminCoupons(limit = 200) {
  return db
    .select({ coupon: coupons, sellerName: sellers.displayName })
    .from(coupons)
    .leftJoin(sellers, eq(coupons.sellerId, sellers.id))
    .orderBy(desc(coupons.createdAt))
    .limit(limit);
}

export async function getCouponUsageCount(couponId: string) {
  const rows = await db.select({ value: count() }).from(couponUsages).where(eq(couponUsages.couponId, couponId));
  return Number(rows[0]?.value ?? 0);
}
