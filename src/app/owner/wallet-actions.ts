"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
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

  let newBalance = 0;
  let errorMsg = "";
  try {
    const result = await rpcAdminTopup(adminId, target.id, parsed.data.amount, parsed.data.reference, parsed.data.note);
    newBalance = Number(result.balance);
  } catch (error) {
    errorMsg = walletErrorMessage(error);
  }
  if (errorMsg) go("err", errorMsg);

  revalidateTag(`wallet:${target.id}`, "max");
  revalidateTag("admin:topups", "max");
  revalidatePath("/owner/wallet");
  go("ok", `تم شحن المحفظة. الرصيد الجديد ${newBalance.toFixed(2)} ج.م`);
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

  let newBalance = 0;
  let errorMsg = "";
  try {
    const result = await rpcAdminAdjust(adminId, parsed.data.userId, parsed.data.amount, parsed.data.reference, parsed.data.note);
    newBalance = Number(result.balance);
  } catch (error) {
    errorMsg = walletErrorMessage(error);
  }
  if (errorMsg) go("err", errorMsg);

  revalidateTag(`wallet:${parsed.data.userId}`, "max");
  revalidatePath("/owner/wallet");
  go("ok", `تم تسجيل التسوية. الرصيد ${newBalance.toFixed(2)} ج.م`);
}

export async function reviewTopupAction(fd: FormData): Promise<void> {
  const adminId = await requireAdmin();
  const parsed = reviewTopupSchema.safeParse({
    requestId: String(fd.get("requestId") ?? ""),
    decision: String(fd.get("decision") ?? ""),
    note: String(fd.get("note") ?? "").trim(),
  });
  if (!parsed.success) go("err", firstZodError(parsed.error));

  let targetUserId: string | undefined;
  let errorMsg = "";
  try {
    const result = await rpcReviewTopup(adminId, parsed.data.requestId, parsed.data.decision, parsed.data.note);
    targetUserId = result?.user_id;
  } catch (error) {
    errorMsg = walletErrorMessage(error);
  }
  if (errorMsg) go("err", errorMsg);

  if (targetUserId) revalidateTag(`wallet:${targetUserId}`, "max");
  revalidateTag("admin:topups", "max");
  revalidatePath("/owner/wallet");
  go("ok", parsed.data.decision === "approve" ? "تم اعتماد الشحن وإضافته للرصيد." : "تم رفض طلب الشحن.");
}

export async function setRoleAction(fd: FormData): Promise<void> {
  const adminId = await requireAdmin();
  const parsed = setRoleSchema.safeParse({ userId: String(fd.get("userId") ?? ""), role: String(fd.get("role") ?? "") });
  if (!parsed.success) go("err", firstZodError(parsed.error));

  let errorMsg = "";
  try {
    await rpcSetRole(adminId, parsed.data.userId, parsed.data.role);
  } catch (error) {
    errorMsg = walletErrorMessage(error);
  }
  if (errorMsg) go("err", errorMsg);

  revalidatePath("/owner/wallet");
  revalidatePath("/owner");
  go("ok", "تم تحديث الدور.");
}

export async function shopDecisionAction(fd: FormData): Promise<void> {
  const adminId = await requireAdmin();
  const parsed = shopDecisionSchema.safeParse({
    shopId: String(fd.get("shopId") ?? ""),
    approve: String(fd.get("approve") ?? "") === "1",
    note: String(fd.get("note") ?? "").trim(),
  });
  if (!parsed.success) go("err", firstZodError(parsed.error));

  let errorMsg = "";
  try {
    await rpcApproveShop(adminId, parsed.data.shopId, parsed.data.approve, parsed.data.note);
  } catch (error) {
    errorMsg = walletErrorMessage(error);
  }
  if (errorMsg) go("err", errorMsg);

  revalidatePath("/owner/wallet");
  revalidatePath("/owner/market");
  revalidatePath("/marketplace");
  go("ok", parsed.data.approve ? "تم اعتماد المكتبة." : "تم إيقاف المكتبة.");
}

export async function reconcileAction(): Promise<void> {
  const adminId = await requireAdmin();
  let result: Awaited<ReturnType<typeof rpcReconcileWallets>> | null = null;
  let errorMsg = "";
  try {
    result = await rpcReconcileWallets(adminId);
  } catch (error) {
    errorMsg = walletErrorMessage(error);
  }
  if (errorMsg) go("err", errorMsg);

  revalidatePath("/owner/wallet");
  go("ok", `تمت مراجعة ${result?.checked ?? 0} محفظة. فروقات: ${result?.incidents ?? 0}`);
}
