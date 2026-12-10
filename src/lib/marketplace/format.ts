// =============================================================================
// FARHA DIGITAL Marketplace — shared formatting / validation helpers.
// Money is always stored as integer piastres (EGP cents). No rounding of
// commission happens in the UI; all totals are computed on the server.
// =============================================================================

export function formatEgp(cents: number | null | undefined): string {
  const value = Number(cents ?? 0) / 100;
  const pretty = value.toLocaleString("en-US", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${pretty} ج.م`;
}

export function formatNumber(value: number | null | undefined): string {
  return Number(value ?? 0).toLocaleString("en-US");
}

export function formatDate(input: Date | string | null | undefined): string {
  if (!input) return "—";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(input: Date | string | null | undefined): string {
  if (!input) return "—";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("ar-EG", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Parse a user-entered EGP amount ("200" / "200.50") into integer cents. */
export function parseEgpToCents(raw: FormDataEntryValue | string | number | null | undefined): number {
  if (typeof raw === "number") return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) : 0;
  const text = String(raw ?? "").replace(/[^\d.]/g, "");
  const value = Number.parseFloat(text);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100);
}

export function centsToEgpInput(cents: number | null | undefined): string {
  return ((Number(cents ?? 0) / 100) * 1).toString();
}

/** Basis points (1% = 100bps). */
export function percentToBps(percent: number): number {
  const p = Math.min(90, Math.max(0, Number(percent) || 0));
  return Math.round(p * 100);
}

export function bpsToPercent(bps: number | null | undefined): number {
  return (Number(bps ?? 0) || 0) / 100;
}

/** Server-side commission math — the ONLY place fees/earnings are derived. */
export function splitCommission(grossCents: number, commissionBps: number): {
  commissionBps: number;
  platformFeeCents: number;
  sellerEarningsCents: number;
} {
  const safeGross = Math.max(0, Math.round(grossCents));
  const safeBps = Math.min(9000, Math.max(0, Math.round(commissionBps)));
  const platformFeeCents = Math.round((safeGross * safeBps) / 10000);
  return {
    commissionBps: safeBps,
    platformFeeCents,
    sellerEarningsCents: Math.max(0, safeGross - platformFeeCents),
  };
}

const LATIN_SLUG_RE = /[^a-z0-9]+/g;

/** URL-safe slug; Arabic-only names fall back to a stable latin base + random. */
export function makeSlug(input: string, fallback = "item"): string {
  const base = String(input ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\x00-\x7F]/g, "")
    .replace(LATIN_SLUG_RE, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const root = base.length >= 2 ? base : fallback;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${root}-${rand}`;
}

export function makeOrderNumber(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `FRH-${ts}-${rand}`;
}

export function isValidUuid(value: string | null | undefined): boolean {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export const PRODUCT_STATUS_LABEL: Record<string, string> = {
  draft: "مسودة",
  pending: "بانتظار الموافقة",
  approved: "منشور",
  rejected: "مرفوض",
  archived: "مؤرشف",
};

export const SELLER_STATUS_LABEL: Record<string, string> = {
  pending: "طلب جديد",
  approved: "بائع معتمد",
  suspended: "موقوف",
  rejected: "مرفوض",
};

export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: "بانتظار تأكيد الدفع",
  paid: "مدفوع",
  failed: "فشل الدفع",
  cancelled: "ملغي",
  refunded: "مسترد",
};

export const DELIVERY_STATUS_LABEL: Record<string, string> = {
  pending: "لم يُسلَّم",
  preparing: "قيد التجهيز",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

export const WITHDRAWAL_STATUS_LABEL: Record<string, string> = {
  pending: "بانتظار المراجعة",
  paid: "تم التحويل",
  rejected: "مرفوض",
};
