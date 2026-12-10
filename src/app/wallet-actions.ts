"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { buySchema, firstZodError, moneyFromInput, topupRequestSchema } from "@/lib/schemas";
import { uploadAndRecordImage } from "@/lib/storage";
import { rpcBuyProduct, rpcRequestTopup, walletErrorMessage } from "@/lib/wallet";

function back(path: string, kind: "ok" | "err", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(message)}`);
}

function safeProductPath(rawSlug: string): string {
  const clean = rawSlug.trim().slice(0, 80);
  if (clean && /^[a-z0-9-]+$/i.test(clean)) return `/marketplace/${clean}`;
  return "/marketplace";
}

/** Customer: submit a manual top-up request. The receipt is NOT money. */
export async function requestTopupAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/wallet");

  const parsed = topupRequestSchema.safeParse({
    amount: moneyFromInput(fd.get("amount")),
    method: String(fd.get("method") ?? ""),
    reference: String(fd.get("reference") ?? "").trim(),
    proofUrl: "",
  });
  if (!parsed.success) back("/wallet", "err", firstZodError(parsed.error));

  const limit = await checkRateLimit("topup", user.id);
  if (!limit.allowed) back("/wallet", "err", "عدد طلبات الشحن كثير. حاول بعد قليل.");

  let proofUrl = "";
  const file = fd.get("proof");
  if (file instanceof File && file.size > 0) {
    let uploadFailed = false;
    try {
      // Payment proofs go to the private farha-pied bucket (admin-only access).
      const uploaded = await uploadAndRecordImage({ userId: user.id, file, purpose: "payment_proof" });
      proofUrl = uploaded.url;
    } catch {
      uploadFailed = true;
    }
    if (uploadFailed) back("/wallet", "err", "تعذر رفع إثبات الدفع. تأكد أن الملف صورة صحيحة.");
  }

  let result: Awaited<ReturnType<typeof rpcRequestTopup>> | null = null;
  let errorMsg = "";
  try {
    result = await rpcRequestTopup(user.id, parsed.data.amount, parsed.data.method, parsed.data.reference, proofUrl);
  } catch (error) {
    errorMsg = walletErrorMessage(error);
  }
  if (errorMsg) back("/wallet", "err", errorMsg);

  revalidateTag(`wallet:${user.id}`, "max");
  revalidateTag("admin:topups", "max");
  revalidatePath("/wallet");
  revalidatePath("/owner/wallet");
  back("/wallet", "ok", `تم إرسال طلب الشحن رقم ${String(result?.request_id ?? "").slice(0, 8)} للمراجعة.`);
}

/** Customer: buy with wallet balance. Price is resolved by buy_product() in SQL. */
export async function buyWithWalletAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  const productId = String(fd.get("productId") ?? "");
  const idempotencyKey = String(fd.get("idempotencyKey") ?? "");
  const path = safeProductPath(String(fd.get("slug") ?? ""));
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);

  const parsed = buySchema.safeParse({ productId, idempotencyKey });
  if (!parsed.success) back(path, "err", firstZodError(parsed.error));

  const limit = await checkRateLimit("buy", user.id);
  if (!limit.allowed) back(path, "err", "محاولات شراء كثيرة. انتظر شوية وجرّب تاني.");

  let result: Awaited<ReturnType<typeof rpcBuyProduct>> | null = null;
  let errorMsg = "";
  try {
    result = await rpcBuyProduct(user.id, parsed.data.productId, parsed.data.idempotencyKey);
  } catch (error) {
    errorMsg = walletErrorMessage(error);
  }
  if (errorMsg) back(path, "err", errorMsg);

  revalidateTag(`wallet:${user.id}`, "max");
  revalidateTag("orders", "max");
  revalidatePath("/wallet");
  revalidatePath("/dashboard/purchases");

  if (!result?.order_number) {
    redirect("/dashboard/purchases");
  }
  const message = result.replayed ? "تمت إضافة الطلب مرة واحدة فقط بدون خصم إضافي." : "تم الشراء من رصيدك بنجاح.";
  redirect(`/orders/${encodeURIComponent(result.order_number)}?ok=${encodeURIComponent(message)}`);
}
