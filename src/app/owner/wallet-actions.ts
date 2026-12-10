"use server";

import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { adminAdjustSchema, adminTopupSchema, firstZodError, moneyFromInput, reviewTopupSchema, setRoleSchema, shopDecisionSchema } from "@/lib/schemas";
import {
  getAppRole,
  rpcAdminAdjust,
  rpcAdminTopup,
  rpcApproveShop,
  rpcReconcileWallets,
  rpcReviewTopup,
  rpcSetRole,
  walletErrorMessage,
} from "@/lib/wallet";
import { getCurrentUser } from "@/lib/auth";

function go(kind: "ok" | "err", message: string): never {
  redirect(`/owner/wallet?${kind}=${encodeURIComponent(message)}`);
}

/** Every admin mutation re-checks the role from the DB (never from a cookie/JWT claim). */
async function requireAdmin(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/owner/wallet");
  const role = await getAppRole(user.id);
  if (role !== "admin") go("err", "غير مصرح لك بتنفيذ عمليات مالية.");
  const limit = await checkRateLimit("admin", user.id);
  if (!limit.allowed) go("err", "عدد العمليات كبير. حاول بعد قليل.");
  return user.id;
}

export async function adminTopupAction(fd: FormData): Promise<void> {
  const adminId = await requireAdmin();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const parsed = adminTopupSchema.safeParse({
    userEmail: email,
    amount: moneyFromInput(fd.get("amount")),
    reference: String(fd.get("reference") ?? "").trim(),
    note: String(fd.get("note") ?? "").trim(),
  });
  if (!parsed.success) go("err", firstZodError(parsed.error));
  const [target] = await db.select({ id: users.id }).from(users).where(eq(users.email, parsed.data.userEmail)).limit(1);
  if (!target) go("err", "لا يوجد مستخدم بهذا البريد.");
  try {
    const result = await rpcAdminTopup(adminId, target.id, parsed.data.amount, parsed.data.reference, parsed.data.note);
    revalidateTag(`wallet:${target.id}`, "max");
    revalidateTag("admin:topups", "max");
    go("ok", `تم شحن المحفظة. الرصيد الجديد ${Number(result.balance).toFixed(2)} ج.م`);
  } catch (error) {
    go("err", walletErrorMessage(error));
  }
}

export async function adminAdjustAction(fd: FormData): Promise<void> {
  const adminId = await requireAdmin();
  const parsed = adminAdjustSchema.safeParse({
    userId: String(fd.get("userId") ?? ""),
    amount: moneyFromInput(fd.get("amount")),
    reference: String(fd.get("reference") ?? "").trim(),
    note: String(fd.get("note") ?? "").trim(),
  });
  if (!parsed.success) go("err", firstZodError(parsed.error));
  try {
    const result = await rpcAdminAdjust(adminId, parsed.data.userId, parsed.data.amount, parsed.data.reference, parsed.data.note);
    revalidateTag(`wallet:${parsed.data.userId}`, "max");
    go("ok", `تم تسجيل التسوية. الرصيد ${Number(result.balance).toFixed(2)} ج.م`);
  } catch (error) {
    go("err", walletErrorMessage(error));
  }
}

export async function reviewTopupAction(fd: FormData): Promise<void> {
  const adminId = await requireAdmin();
  const parsed = reviewTopupSchema.safeParse({
    requestId: String(fd.get("requestId") ?? ""),
    decision: String(fd.get("decision") ?? ""),
    note: String(fd.get("note") ?? "").trim(),
  });
  if (!parsed.success) go("err", firstZodError(parsed.error));
  try {
    await rpcReviewTopup(adminId, parsed.data.requestId, parsed.data.decision, parsed.data.note);
    revalidateTag("admin:topups", "max");
    go("ok", parsed.data.decision === "approve" ? "تم اعتماد الشحن وإضافته للرصيد." : "تم رفض طلب الشحن.");
  } catch (error) {
    go("err", walletErrorMessage(error));
  }
}

export async function setRoleAction(fd: FormData): Promise<void> {
  const adminId = await requireAdmin();
  const parsed = setRoleSchema.safeParse({ userId: String(fd.get("userId") ?? ""), role: String(fd.get("role") ?? "") });
  if (!parsed.success) go("err", firstZodError(parsed.error));
  try {
    await rpcSetRole(adminId, parsed.data.userId, parsed.data.role);
    go("ok", "تم تحديث الدور.");
  } catch (error) {
    go("err", walletErrorMessage(error));
  }
}

export async function shopDecisionAction(fd: FormData): Promise<void> {
  const adminId = await requireAdmin();
  const parsed = shopDecisionSchema.safeParse({
    shopId: String(fd.get("shopId") ?? ""),
    approve: String(fd.get("approve") ?? "") === "1",
    note: String(fd.get("note") ?? "").trim(),
  });
  if (!parsed.success) go("err", firstZodError(parsed.error));
  try {
    await rpcApproveShop(adminId, parsed.data.shopId, parsed.data.approve, parsed.data.note);
    go("ok", parsed.data.approve ? "تم اعتماد المكتبة." : "تم إيقاف المكتبة.");
  } catch (error) {
    go("err", walletErrorMessage(error));
  }
}

export async function reconcileAction(): Promise<void> {
  const adminId = await requireAdmin();
  try {
    const result = await rpcReconcileWallets(adminId);
    go("ok", `تمت مراجعة ${result.checked} محفظة. فروقات: ${result.incidents}`);
  } catch (error) {
    go("err", walletErrorMessage(error));
  }
}
