import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  platformSettings,
  sellerApplications,
  sellers,
  stores,
  type Seller,
  type Store,
  type User,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { percentToBps } from "@/lib/marketplace/format";

// =============================================================================
// Server-side marketplace access control & settings.
// Every seller query/action derives the seller from the authenticated session
// and scopes by seller.id. A seller can never address another seller's rows.
// =============================================================================

export const DEFAULT_COMMISSION_PERCENT = 15;
export const DEFAULT_MIN_WITHDRAWAL_EGP = 100;

export type MarketplaceSettings = {
  commissionPercent: number;
  currency: string;
  requireProductApproval: boolean;
  requireSellerApproval: boolean;
  paymentInstructions: string;
  minWithdrawalEgp: number;
  supportWhatsapp: string;
};

export const DEFAULT_MARKETPLACE_SETTINGS: MarketplaceSettings = {
  commissionPercent: DEFAULT_COMMISSION_PERCENT,
  currency: "EGP",
  requireProductApproval: true,
  requireSellerApproval: true,
  paymentInstructions:
    "حوّل قيمة الطلب عبر إنستاباي أو فودافون كاش على الرقم الموضّح من المالك، ثم ارفع صورة الإيصال. لا يُعتدّ بالإيصال كدفعة مؤكدة إلا بعد مراجعة المالك وتأكيده اليدوي.",
  minWithdrawalEgp: DEFAULT_MIN_WITHDRAWAL_EGP,
  supportWhatsapp: "",
};

export const getMarketplaceSettings = cache(async (): Promise<MarketplaceSettings> => {
  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, "marketplace_settings"))
      .limit(1);
    const value = row?.value as Partial<MarketplaceSettings> | undefined;
    if (!value || typeof value !== "object") return DEFAULT_MARKETPLACE_SETTINGS;
    return {
      commissionPercent:
        typeof value.commissionPercent === "number" && value.commissionPercent >= 0 && value.commissionPercent <= 90
          ? value.commissionPercent
          : DEFAULT_MARKETPLACE_SETTINGS.commissionPercent,
      currency: typeof value.currency === "string" && value.currency ? value.currency : "EGP",
      requireProductApproval: value.requireProductApproval !== false,
      requireSellerApproval: value.requireSellerApproval !== false,
      paymentInstructions:
        typeof value.paymentInstructions === "string" && value.paymentInstructions.trim()
          ? value.paymentInstructions
          : DEFAULT_MARKETPLACE_SETTINGS.paymentInstructions,
      minWithdrawalEgp:
        typeof value.minWithdrawalEgp === "number" && value.minWithdrawalEgp > 0
          ? value.minWithdrawalEgp
          : DEFAULT_MIN_WITHDRAWAL_EGP,
      supportWhatsapp: typeof value.supportWhatsapp === "string" ? value.supportWhatsapp : "",
    };
  } catch {
    return DEFAULT_MARKETPLACE_SETTINGS;
  }
});

export async function getPlatformCommissionBps(): Promise<number> {
  const settings = await getMarketplaceSettings();
  return percentToBps(settings.commissionPercent);
}

/** Per-seller override wins; otherwise the platform default applies. */
export function resolveCommissionBps(
  seller: Pick<Seller, "commissionRateBps">,
  platformBps: number,
): number {
  if (typeof seller.commissionRateBps === "number" && seller.commissionRateBps >= 0) {
    return seller.commissionRateBps;
  }
  return platformBps;
}

export type SellerContext = { user: User; seller: Seller; store: Store };

/** Returns the approved seller context for the current session, or null. */
export const getSellerContext = cache(async (): Promise<SellerContext | null> => {
  const user = await getCurrentUser();
  if (!user || !user.isActive) return null;

  const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
  if (!seller || seller.status !== "approved") return null;

  const [store] = await db.select().from(stores).where(eq(stores.sellerId, seller.id)).limit(1);
  if (!store || !store.isActive) return null;

  return { user, seller, store };
});

export type SellerOnboarding = {
  user: User | null;
  seller: Seller | null;
  store: Store | null;
  latestApplication: typeof sellerApplications.$inferSelect | null;
};

/** Full onboarding state for /sell (pending/rejected/suspended included). */
export const getSellerOnboarding = cache(async (): Promise<SellerOnboarding> => {
  const user = await getCurrentUser();
  if (!user) return { user: null, seller: null, store: null, latestApplication: null };

  const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
  const [store] = seller
    ? await db.select().from(stores).where(eq(stores.sellerId, seller.id)).limit(1)
    : [undefined];
  const [latestApplication] = await db
    .select()
    .from(sellerApplications)
    .where(eq(sellerApplications.userId, user.id))
    .orderBy(sellerApplications.createdAt)
    .limit(1);

  return { user, seller: seller ?? null, store: store ?? null, latestApplication: latestApplication ?? null };
});

/** Lightweight guard for server actions: throws a coded error when forbidden. */
export async function requireSellerContext(): Promise<SellerContext> {
  const ctx = await getSellerContext();
  if (!ctx) {
    const error = new Error("FORBIDDEN_SELLER") as Error & { code?: string };
    error.code = "FORBIDDEN_SELLER";
    throw error;
  }
  return ctx;
}
