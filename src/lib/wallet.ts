import { and, desc, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, customerWalletTransactions, orders, products, topupRequests, userRoles, users, wallets, walletIncidents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

/** Arabic messages for the error codes raised by the SQL functions. */
const ERROR_MESSAGES: Record<string, string> = {
  FORBIDDEN: "غير مصرح لك بتنفيذ هذه العملية.",
  UNAUTHENTICATED: "سجّل الدخول أولاً.",
  INVALID_USER: "المستخدم غير موجود.",
  INVALID_AMOUNT: "المبلغ غير صالح.",
  AMOUNT_OUT_OF_RANGE: "المبلغ خارج الحدود المسموحة للشحن.",
  INVALID_REFERENCE: "رقم العملية غير صالح.",
  DUPLICATE_REFERENCE: "رقم العملية مستخدم من قبل — لا يمكن تكرار نفس التحويل.",
  BALANCE_CAP_EXCEEDED: "سيتم تجاوز الحد الأقصى لرصيد المحفظة.",
  INSUFFICIENT_BALANCE: "الرصيد غير كافٍ.",
  INSUFFICIENT_FUNDS: "رصيد المحفظة غير كافٍ لإتمام الشراء.",
  NOTE_REQUIRED: "اكتب سبباً واضحاً للتسوية.",
  INVALID_ROLE: "الدور غير صالح.",
  LAST_ADMIN: "لا يمكن إزالة آخر أدمن في المنصة.",
  SHOP_NOT_FOUND: "المتجر غير موجود.",
  SHOP_NOT_APPROVED: "المتجر غير معتمد بعد.",
  PRODUCT_NOT_FOUND: "المنتج غير موجود.",
  PRODUCT_INACTIVE: "المنتج غير متاح للبيع حالياً.",
  INVALID_PRICE: "سعر المنتج غير صالح.",
  CANNOT_BUY_OWN_PRODUCT: "لا يمكنك شراء منتج من مكتبتك.",
  ALREADY_OWNED: "اشتريت هذا المنتج بالفعل (منتج بنسخة واحدة).",
  INVALID_IDEMPOTENCY_KEY: "مفتاح العملية غير صالح.",
  IDEMPOTENCY_CONFLICT: "تم استخدام مفتاح العملية من حساب آخر.",
  INVALID_METHOD: "وسيلة الدفع غير مدعومة.",
  INVALID_DECISION: "القرار غير صالح.",
  REQUEST_NOT_FOUND: "طلب الشحن غير موجود.",
  REQUEST_ALREADY_REVIEWED: "تمت مراجعة هذا الطلب بالفعل.",
  DOWNLOAD_LIMIT_REACHED: "وصلت للحد الأقصى المسموح لتحميل هذا الملف.",
  INVALID_TITLE: "اسم المنتج غير صالح.",
  INVALID_RATE_LIMIT_ARGS: "خطأ في إعداد الحد الأقصى للطلبات.",
  APPEND_ONLY_TABLE: "هذا السجل غير قابل للتعديل أو الحذف.",
};

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function collectErrorText(error: unknown, depth = 0): { text: string; pgCode?: string } {
  if (!error || depth > 4) return { text: "" };
  if (error instanceof Error) {
    const withMeta = error as Error & { cause?: unknown; code?: string };
    const nested = collectErrorText(withMeta.cause, depth + 1);
    return {
      text: `${error.message} ${nested.text}`.trim(),
      pgCode: withMeta.code || nested.pgCode,
    };
  }
  if (typeof error === "object") {
    const obj = error as { message?: unknown; cause?: unknown; code?: unknown };
    const nested = collectErrorText(obj.cause, depth + 1);
    return {
      text: `${typeof obj.message === "string" ? obj.message : String(error)} ${nested.text}`.trim(),
      pgCode: typeof obj.code === "string" ? obj.code : nested.pgCode,
    };
  }
  return { text: String(error) };
}

export function walletErrorMessage(error: unknown): string {
  // DrizzleQueryError wraps the underlying pg error inside .cause, so inspect the full chain.
  const { text: raw, pgCode } = collectErrorText(error);
  for (const [code, message] of Object.entries(ERROR_MESSAGES)) {
    if (raw.includes(code)) return message;
  }
  if (pgCode === "23505") return ERROR_MESSAGES.DUPLICATE_REFERENCE;
  return "تعذر إتمام العملية. حاول مرة أخرى.";
}

/**
 * Runs a set of statements inside a single transaction with the database-level
 * actor set to this user. The SQL functions read auth.uid(); they never accept
 * the caller id as a parameter, so a forged request cannot impersonate another account.
 */
export async function asActor<T>(userId: string, run: (tx: DbTransaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('request.jwt.claim.sub', ${userId}, true)`);
    return run(tx);
  });
}

/** Runs an RPC with the session actor and returns the JSON result. */
async function callRpc<T>(userId: string, statement: ReturnType<typeof sql>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('request.jwt.claim.sub', ${userId}, true)`);
    const result = await tx.execute(statement);
    const rows = (result as unknown as { rows: Record<string, unknown>[] }).rows ?? [];
    const first = rows[0] ?? {};
    return (first[Object.keys(first)[0]] ?? null) as T;
  });
}
export type WalletSummary = { balance: number; version: number; transactions: (typeof customerWalletTransactions.$inferSelect)[] };

export async function getWalletSummary(userId: string): Promise<{ balance: number; version: number }> {
  const [row] = await db.select({ balance: wallets.balance, version: wallets.version }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
  return { balance: Number(row?.balance ?? 0), version: row?.version ?? 0 };
}

export async function getWalletTransactions(userId: string, limit = 50) {
  return db
    .select({
      id: customerWalletTransactions.id,
      type: customerWalletTransactions.type,
      amount: customerWalletTransactions.amount,
      balanceAfter: customerWalletTransactions.balanceAfter,
      reference: customerWalletTransactions.reference,
      note: customerWalletTransactions.note,
      createdAt: customerWalletTransactions.createdAt,
    })
    .from(customerWalletTransactions)
    .where(eq(customerWalletTransactions.userId, userId))
    .orderBy(desc(customerWalletTransactions.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));
}

export async function getAppRole(userId: string) {
  const [row] = await db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, userId)).limit(1);
  return row?.role ?? "customer";
}

// ---------------------------------------------------------------------------
// RPC wrappers (admin functions are revoked from anon/authenticated; the server
// verifies the admin role before calling them).
// ---------------------------------------------------------------------------
export async function rpcBuyProduct(userId: string, productId: string, idempotencyKey: string) {
  return callRpc<{ order_id: string; order_number: string; balance: number; price: number; replayed: boolean }>(
    userId,
    sql`select public.buy_product(${productId}::uuid, ${idempotencyKey}) as r`,
  );
}

export async function rpcRequestTopup(userId: string, amount: number, method: string, reference: string, proofUrl: string) {
  return callRpc<{ request_id: string; status: string }>(
    userId,
    sql`select public.request_topup(${amount}::numeric, ${method}, ${reference}, ${proofUrl}) as r`,
  );
}

export async function rpcAdminTopup(adminId: string, userId: string, amount: number, reference: string, note: string) {
  return callRpc<{ transaction_id: string; balance: number }>(
    adminId,
    sql`select public.admin_topup(${userId}::uuid, ${amount}::numeric, ${reference}, ${note}) as r`,
  );
}

export async function rpcAdminAdjust(adminId: string, userId: string, amount: number, reference: string, note: string) {
  return callRpc<{ transaction_id: string; balance: number }>(
    adminId,
    sql`select public.admin_adjust_wallet(${userId}::uuid, ${amount}::numeric, ${reference}, ${note}) as r`,
  );
}

export async function rpcReviewTopup(adminId: string, requestId: string, decision: "approve" | "reject", note: string) {
  return callRpc<{ request_id: string; status: string; user_id?: string }>(
    adminId,
    sql`select public.admin_review_topup(${requestId}::uuid, ${decision}, ${note}) as r`,
  );
}

export async function rpcSetRole(adminId: string, userId: string, role: "admin" | "seller" | "customer") {
  return callRpc<{ user_id: string; role: string }>(adminId, sql`select public.admin_set_role(${userId}::uuid, ${role}) as r`);
}

export async function rpcApproveShop(adminId: string, shopId: string, approve: boolean, note: string) {
  return callRpc<{ shop_id: string; status: string }>(adminId, sql`select public.approve_shop(${shopId}::uuid, ${approve}, ${note}) as r`);
}

export async function rpcReconcileWallets(actorId: string) {
  return callRpc<{ checked: number; incidents: number }>(actorId, sql`select public.reconcile_wallets() as r`);
}

export async function rpcRecordDownload(userId: string, orderId: string, ip: string | null) {
  return callRpc<{ product_id: string; title: string; file_url: string; downloads: number; limit: number; ttl_seconds: number }>(
    userId,
    sql`select public.record_download(${orderId}::uuid, ${ip}) as r`,
  );
}

// ---------------------------------------------------------------------------
// Reads for dashboards
// ---------------------------------------------------------------------------
export async function getAdminOverview() {
  const result = await db.execute(sql`
    select
      (select count(*) from public.wallets)::int as wallets,
      (select coalesce(sum(balance),0) from public.wallets)::numeric as total_balance,
      (select coalesce(sum(amount),0) from public.wallet_transactions where type='topup')::numeric as total_topups,
      (select coalesce(sum(-amount),0) from public.wallet_transactions where type='purchase')::numeric as total_spent,
      (select count(*) from public.topup_requests where status='pending')::int as pending_topups,
      (select count(*) from public.shops where status='pending')::int as pending_shops,
      (select count(*) from public.orders where status in ('paid','completed'))::int as paid_orders,
      (select count(*) from public.wallet_incidents where resolved=false)::int as incidents,
      (select count(*) from public.audit_log where created_at > now() - interval '24 hours')::int as actions_24h
  `);
  const r = ((result as unknown as { rows: Record<string, string>[] }).rows ?? [])[0] ?? {};
  const n = (k: string) => Number(r[k] ?? 0);
  return {
    wallets: n("wallets"),
    totalBalance: n("total_balance"),
    totalTopups: n("total_topups"),
    totalSpent: n("total_spent"),
    pendingTopups: n("pending_topups"),
    pendingShops: n("pending_shops"),
    paidOrders: n("paid_orders"),
    incidents: n("incidents"),
    actions24h: n("actions_24h"),
  };
}

export async function getPendingTopups() {
  return db
    .select({
      id: topupRequests.id,
      userId: topupRequests.userId,
      amount: topupRequests.amount,
      method: topupRequests.method,
      payerReference: topupRequests.payerReference,
      proofUrl: topupRequests.proofUrl,
      status: topupRequests.status,
      note: topupRequests.note,
      createdAt: topupRequests.createdAt,
      email: users.email,
      name: users.name,
    })
    .from(topupRequests)
    .innerJoin(users, eq(users.id, topupRequests.userId))
    .where(eq(topupRequests.status, "pending"))
    .orderBy(desc(topupRequests.createdAt))
    .limit(50);
}

export async function getIncidents() {
  return db.select().from(walletIncidents).where(eq(walletIncidents.resolved, false)).orderBy(desc(walletIncidents.createdAt)).limit(20);
}

export async function getRecentAudit(limit = 40) {
  return db
    .select({ id: auditLog.id, action: auditLog.action, targetType: auditLog.targetType, targetId: auditLog.targetId, createdAt: auditLog.createdAt, details: auditLog.details })
    .from(auditLog)
    .orderBy(desc(auditLog.createdAt))
    .limit(Math.min(limit, 100));
}

export async function hasPurchased(userId: string, productId: string) {
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        or(eq(orders.buyerId, userId), eq(orders.userId, userId)),
        eq(orders.productId, productId),
        sql`${orders.status} in ('paid','completed')`,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function getUserPurchasedProducts(userId: string, limit = 30) {
  return db
    .select({
      orderId: orders.id,
      orderNumber: orders.orderNumber,
      downloadCount: orders.downloadCount,
      createdAt: orders.createdAt,
      title: products.title,
      slug: products.slug,
      productId: products.id,
      downloadLimit: products.downloadLimit,
      hasFile: sql<boolean>`coalesce(nullif(${products.downloadFileUrl}, ''), null) is not null`,
    })
    .from(orders)
    .innerJoin(products, eq(products.id, orders.productId))
    .where(and(or(eq(orders.buyerId, userId), eq(orders.userId, userId)), sql`${orders.status} in ('paid','completed')`))
    .orderBy(desc(orders.createdAt))
    .limit(Math.min(limit, 100));
}

export async function requireUserId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error("UNAUTHENTICATED");
  return user.id;
}
