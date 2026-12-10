import { and, asc, desc, eq, gte, ilike, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { productCategories, products, sellers, stores, type Product, type Store } from "@/db/schema";
import { effectivePriceCents, formatMoney, isSaleActive } from "@/lib/marketplace";
import type { ProductCardData } from "@/components/market/ui";

/** Visibility rule for the public catalogue. */
export const publicProductWhere = () =>
  and(eq(products.status, "approved"), eq(products.isActive, true), isNull(products.deletedAt), eq(stores.status, "active"), eq(sellers.status, "active"));

/** SQL expression for the currently effective price (sale price only while the sale window is active). */
const effectivePriceSql = sql<number>`CASE WHEN ${products.salePriceCents} IS NOT NULL
  AND ${products.salePriceCents} < ${products.priceCents}
  AND (${products.saleStartsAt} IS NULL OR ${products.saleStartsAt} <= now())
  AND (${products.saleEndsAt} IS NULL OR ${products.saleEndsAt} > now())
  THEN ${products.salePriceCents} ELSE ${products.priceCents} END`;

export function toCard(p: Product, s: Pick<Store, "name" | "slug">): ProductCardData {
  const onSale = isSaleActive(p);
  return {
    slug: p.slug,
    title: p.title,
    image: p.images[0] ?? null,
    priceLabel: effectivePriceCents(p) === 0 ? "مجاناً" : formatMoney(effectivePriceCents(p), p.currency),
    originalLabel: onSale ? formatMoney(p.priceCents, p.currency) : null,
    occasion: p.occasion,
    storeName: s.name,
    storeSlug: s.slug,
    ratingAvg: p.ratingAvg,
    ratingCount: p.ratingCount,
    salesCount: p.salesCount,
  };
}

export type CatalogFilters = {
  q?: string;
  occasion?: string;
  category?: string;
  min?: number | null;
  max?: number | null;
  sort?: string;
  storeId?: string;
  limit?: number;
};

export async function listPublicProducts(f: CatalogFilters) {
  const where: (SQL | undefined)[] = [publicProductWhere()];
  if (f.q) {
    const term = `%${f.q.replace(/[%_]/g, "")}%`;
    where.push(or(ilike(products.title, term), ilike(products.description, term), ilike(stores.name, term)));
  }
  if (f.occasion) where.push(eq(products.occasion, f.occasion));
  if (f.category) where.push(eq(productCategories.slug, f.category));
  if (f.min != null) where.push(gte(effectivePriceSql, f.min));
  if (f.max != null) where.push(lte(effectivePriceSql, f.max));
  if (f.storeId) where.push(eq(products.storeId, f.storeId));

  const order =
    f.sort === "price_asc"
      ? [asc(effectivePriceSql)]
      : f.sort === "price_desc"
        ? [desc(effectivePriceSql)]
        : f.sort === "best"
          ? [desc(products.salesCount), desc(products.createdAt)]
          : f.sort === "rating"
            ? [desc(products.ratingAvg), desc(products.ratingCount)]
            : [desc(products.createdAt)];

  const rows = await db
    .select({ product: products, store: { name: stores.name, slug: stores.slug } })
    .from(products)
    .innerJoin(stores, eq(stores.id, products.storeId))
    .innerJoin(sellers, eq(sellers.id, products.sellerId))
    .leftJoin(productCategories, eq(productCategories.id, products.categoryId))
    .where(and(...where))
    .orderBy(...order)
    .limit(f.limit ?? 60);
  return rows.map((r) => toCard(r.product, r.store));
}

export async function getActiveCategories() {
  return db.select().from(productCategories).where(eq(productCategories.isActive, true)).orderBy(asc(productCategories.sortOrder));
}
