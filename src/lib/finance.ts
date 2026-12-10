import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLogs,
  commissions,
  coupons,
  customerWalletTransactions,
  orderItems,
  orders,
  products,
  sellerWallets,
  sellerWalletTransactions,
  wallets,
  withdrawalRequests,
  type WalletBucket,
} from "@/db/schema";
import { getMarketSettings } from "@/lib/marketplace";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = Tx | typeof db;

export class FinanceError extends Error {}

type WalletMove = {
  bucket: WalletBucket;
  amountCents: number;
  type: string;
  referenceType?: string;
  referenceId?: string;
  note?: string;
  createdBy?: string | null;
};

const BUCKET_COLUMN = {
  pending: "pendingCents",
  available: "availableCents",
  reserved: "reservedCents",
  withdrawn: "withdrawnCents",
} as const;

export async function ensureWallet(tx: Executor, sellerId: string) {
  await tx.insert(sellerWallets).values({ sellerId }).onConflictDoNothing();
}

/**
 * Applies balance moves to ONE seller wallet atomically: locks the wallet row
 * (SELECT ... FOR UPDATE), updates the buckets and appends ledger rows.
 */
export async function applyWalletMoves(tx: Tx, sellerId: string, moves: WalletMove[], opts: { lifetimeDelta?: number } = {}) {
  await ensureWallet(tx, sellerId);
  const [wallet] = await tx.select().from(sellerWallets).where(eq(sellerWallets.sellerId, sellerId)).for("update");
  if (!wallet) throw new FinanceError("المحفظة غير موجودة");
  const next = { ...wallet };
  for (const move of moves) {
    const column = BUCKET_COLUMN[move.bucket];
    next[column] = next[column] + move.amountCents;
    if (move.bucket !== "available" && next[column] < 0) throw new FinanceError("رصيد غير كافٍ لإتمام العملية");
    await tx.insert(sellerWalletTransactions).values({
      sellerId,
      type: move.type,
      bucket: move.bucket,
      amountCents: move.amountCents,
      balanceAfterCents: next[column],
      referenceType: move.referenceType ?? "",
      referenceId: move.referenceId ?? "",
      note: move.note ?? "",
      createdBy: move.createdBy ?? null,
    });
  }
  await tx
    .update(sellerWallets)
    .set({
      pendingCents: next.pendingCents,
      availableCents: next.availableCents,
      reservedCents: next.reservedCents,
      withdrawnCents: next.withdrawnCents,
      lifetimeEarningsCents: wallet.lifetimeEarningsCents + (opts.lifetimeDelta ?? 0),
      updatedAt: new Date(),
    })
    .where(eq(sellerWallets.sellerId, sellerId));
}

async function audit(tx: Executor, actorId: string | null, action: string, entityType: string, entityId: string, metadata: Record<string, unknown> = {}) {
  await tx.insert(auditLogs).values({ actorId, action, entityType, entityId, metadata });
}

/**
 * Marks an order as PAID after the owner manually verified the money was received
 * (or automatically when the total is zero). Records commissions per item and
 * credits each seller's PENDING balance. Idempotent: a paid order is never re-processed.
 */
export async function confirmOrderPayment(orderId: string, actorId: string | null, note = "") {
  const settings = await getMarketSettings();
  const holdMs = settings.earningsHoldDays * 24 * 60 * 60 * 1000;
  await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!order) throw new FinanceError("الطلب غير موجود");
    if (order.status !== "pending" && order.status !== "under_review") throw new FinanceError("لا يمكن تأكيد دفع هذا الطلب في حالته الحالية");

    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    const now = new Date();
    for (const item of items) {
      if (!item.sellerId) continue;
      const [created] = await tx
        .insert(commissions)
        .values({
          orderItemId: item.id,
          orderId,
          sellerId: item.sellerId,
          grossCents: item.unitPriceCents * item.quantity,
          discountCents: item.discountCents,
          paidCents: item.paidCents,
          rateBps: item.commissionRateBps,
          platformFeeCents: item.platformFeeCents,
          sellerEarningCents: item.sellerNetCents,
          status: "pending",
          availableAt: new Date(now.getTime() + holdMs),
        })
        .onConflictDoNothing()
        .returning({ id: commissions.id });
      if (!created) continue;
      if (item.sellerNetCents > 0) {
        await applyWalletMoves(
          tx,
          item.sellerId,
          [{ bucket: "pending", amountCents: item.sellerNetCents, type: "sale", referenceType: "order", referenceId: order.orderNumber, note: item.title }],
          { lifetimeDelta: item.sellerNetCents },
        );
      }
      if (item.productId) {
        await tx.update(products).set({ salesCount: sql`${products.salesCount} + ${item.quantity}` }).where(eq(products.id, item.productId));
      }
    }
    if (order.couponId) {
      await tx.update(coupons).set({ usedCount: sql`${coupons.usedCount} + 1` }).where(eq(coupons.id, order.couponId));
    }
    await tx
      .update(orders)
      .set({ status: "paid", paidAt: now, reviewedBy: actorId, reviewedAt: now, adminNote: note || order.adminNote, updatedAt: now })
      .where(eq(orders.id, orderId));
    await audit(tx, actorId, "order.payment_confirmed", "order", orderId, { total: order.totalCents });
  });
  // Zero hold → make earnings available immediately.
  if (settings.earningsHoldDays === 0) await releaseMaturedEarnings();
}

/** Refunds a paid order and reverses all of its commissions from seller balances. */
export async function refundOrder(orderId: string, actorId: string, note: string) {
  await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!order) throw new FinanceError("الطلب غير موجود");
    if (order.status !== "paid" && order.status !== "completed") throw new FinanceError("يمكن استرداد الطلبات المدفوعة فقط");
    const rows = await tx.select().from(commissions).where(and(eq(commissions.orderId, orderId), inArray(commissions.status, ["pending", "available"]))).for("update");
    for (const c of rows) {
      if (c.sellerEarningCents > 0) {
        await applyWalletMoves(
          tx,
          c.sellerId,
          [{ bucket: c.status === "pending" ? "pending" : "available", amountCents: -c.sellerEarningCents, type: "refund_reversal", referenceType: "order", referenceId: order.orderNumber, note, createdBy: actorId }],
          { lifetimeDelta: -c.sellerEarningCents },
        );
      }
      await tx.update(commissions).set({ status: "reversed" }).where(eq(commissions.id, c.id));
    }
    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    for (const item of items) {
      if (item.productId) {
        await tx.update(products).set({ salesCount: sql`GREATEST(${products.salesCount} - ${item.quantity}, 0)` }).where(eq(products.id, item.productId));
      }
    }
    // If the buyer paid from the internal wallet, refund their balance atomically and append a ledger entry.
    if (order.paymentProvider === "wallet" && order.totalCents > 0) {
      const buyerId = order.buyerId ?? order.userId;
      const refundRef = `REFUND:${order.id}`;
      const [alreadyRefunded] = await tx
        .select({ id: customerWalletTransactions.id })
        .from(customerWalletTransactions)
        .where(eq(customerWalletTransactions.reference, refundRef))
        .limit(1);
      if (!alreadyRefunded) {
        const refundAmount = (order.totalCents / 100).toFixed(2);
        await tx.insert(wallets).values({ userId: buyerId }).onConflictDoNothing();
        const [updatedWallet] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${refundAmount}::numeric`,
            version: sql`${wallets.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, buyerId))
          .returning({ balance: wallets.balance });
        if (!updatedWallet) throw new FinanceError("تعذر استرداد المبلغ إلى محفظة العميل");
        await tx.insert(customerWalletTransactions).values({
          userId: buyerId,
          type: "refund",
          amount: refundAmount,
          balanceAfter: updatedWallet.balance,
          reference: refundRef,
          note: `استرداد الطلب ${order.orderNumber}: ${note}`.slice(0, 300),
          createdBy: actorId,
        });
      }
    }
    await tx.update(orders).set({ status: "refunded", adminNote: note, reviewedBy: actorId, reviewedAt: new Date(), updatedAt: new Date() }).where(eq(orders.id, orderId));
    await audit(tx, actorId, "order.refunded", "order", orderId, { note });
  });
}

/** Moves matured commissions (past the hold period) from pending → available. */
export async function releaseMaturedEarnings(sellerId?: string, force = false): Promise<number> {
  const conditions = [eq(commissions.status, "pending")];
  if (!force) conditions.push(lte(commissions.availableAt, new Date()));
  if (sellerId) conditions.push(eq(commissions.sellerId, sellerId));
  const due = await db.select({ id: commissions.id }).from(commissions).where(and(...conditions)).limit(500);
  let released = 0;
  for (const { id } of due) {
    await db.transaction(async (tx) => {
      const [c] = await tx.select().from(commissions).where(eq(commissions.id, id)).for("update");
      if (!c || c.status !== "pending") return;
      if (c.sellerEarningCents > 0) {
        await applyWalletMoves(tx, c.sellerId, [
          { bucket: "pending", amountCents: -c.sellerEarningCents, type: "release", referenceType: "commission", referenceId: c.id },
          { bucket: "available", amountCents: c.sellerEarningCents, type: "release", referenceType: "commission", referenceId: c.id },
        ]);
      }
      await tx.update(commissions).set({ status: "available", releasedAt: new Date() }).where(eq(commissions.id, c.id));
      released += 1;
    });
  }
  return released;
}

/** Seller withdrawal request: reserves funds from AVAILABLE atomically. */
export async function createWithdrawalRequest(sellerId: string, amountCents: number, method: string, details: string) {
  const settings = await getMarketSettings();
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw new FinanceError("مبلغ غير صالح");
  if (amountCents < settings.minWithdrawalCents) throw new FinanceError("المبلغ أقل من الحد الأدنى للسحب");
  await releaseMaturedEarnings(sellerId);
  return db.transaction(async (tx) => {
    await ensureWallet(tx, sellerId);
    const [wallet] = await tx.select().from(sellerWallets).where(eq(sellerWallets.sellerId, sellerId)).for("update");
    if (!wallet || wallet.availableCents < amountCents) throw new FinanceError("الرصيد المتاح غير كافٍ");
    const [req] = await tx.insert(withdrawalRequests).values({ sellerId, amountCents, method, details }).returning();
    await applyWalletMoves(tx, sellerId, [
      { bucket: "available", amountCents: -amountCents, type: "withdrawal_hold", referenceType: "withdrawal", referenceId: req.id },
      { bucket: "reserved", amountCents, type: "withdrawal_hold", referenceType: "withdrawal", referenceId: req.id },
    ]);
    return req;
  });
}

export async function reviewWithdrawal(id: string, actorId: string, decision: "approve" | "reject" | "paid", note: string, transferReference: string) {
  await db.transaction(async (tx) => {
    const [req] = await tx.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, id)).for("update");
    if (!req) throw new FinanceError("طلب السحب غير موجود");
    const now = new Date();
    if (decision === "approve") {
      if (req.status !== "pending") throw new FinanceError("الطلب ليس قيد المراجعة");
      await tx.update(withdrawalRequests).set({ status: "approved", adminNote: note, reviewedBy: actorId, reviewedAt: now }).where(eq(withdrawalRequests.id, id));
    } else if (decision === "reject") {
      if (req.status !== "pending" && req.status !== "approved") throw new FinanceError("لا يمكن رفض هذا الطلب");
      await applyWalletMoves(tx, req.sellerId, [
        { bucket: "reserved", amountCents: -req.amountCents, type: "withdrawal_rejected", referenceType: "withdrawal", referenceId: id, note, createdBy: actorId },
        { bucket: "available", amountCents: req.amountCents, type: "withdrawal_rejected", referenceType: "withdrawal", referenceId: id, note, createdBy: actorId },
      ]);
      await tx.update(withdrawalRequests).set({ status: "rejected", adminNote: note, reviewedBy: actorId, reviewedAt: now }).where(eq(withdrawalRequests.id, id));
    } else {
      if (req.status !== "approved" && req.status !== "pending") throw new FinanceError("لا يمكن تحويل هذا الطلب");
      if (!transferReference.trim()) throw new FinanceError("اكتب مرجع التحويل الفعلي قبل تأكيد الدفع");
      await applyWalletMoves(tx, req.sellerId, [
        { bucket: "reserved", amountCents: -req.amountCents, type: "withdrawal_paid", referenceType: "withdrawal", referenceId: id, note: transferReference, createdBy: actorId },
        { bucket: "withdrawn", amountCents: req.amountCents, type: "withdrawal_paid", referenceType: "withdrawal", referenceId: id, note: transferReference, createdBy: actorId },
      ]);
      await tx
        .update(withdrawalRequests)
        .set({ status: "paid", adminNote: note || req.adminNote, transferReference: transferReference.trim(), reviewedBy: actorId, reviewedAt: req.reviewedAt ?? now, paidAt: now })
        .where(eq(withdrawalRequests.id, id));
    }
    await audit(tx, actorId, `withdrawal.${decision}`, "withdrawal", id, { amount: req.amountCents });
  });
}

/** Manual settlement by the owner: credit (+) or debit (−) the AVAILABLE balance. */
export async function manualAdjustment(sellerId: string, amountCents: number, note: string, actorId: string) {
  if (!Number.isInteger(amountCents) || amountCents === 0) throw new FinanceError("مبلغ التسوية غير صالح");
  if (note.trim().length < 3) throw new FinanceError("اكتب سبب التسوية");
  await db.transaction(async (tx) => {
    await applyWalletMoves(
      tx,
      sellerId,
      [{ bucket: "available", amountCents, type: amountCents > 0 ? "adjustment_credit" : "adjustment_debit", referenceType: "manual", note: note.trim(), createdBy: actorId }],
      { lifetimeDelta: amountCents },
    );
    await audit(tx, actorId, "wallet.adjustment", "seller", sellerId, { amountCents, note });
  });
}
