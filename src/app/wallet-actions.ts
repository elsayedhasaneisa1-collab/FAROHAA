"use server";

import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { firstZodError, moneyFromInput, buySchema, topupRequestSchema } from "@/lib/schemas";
import { uploadAndRecordImage } from "@/lib/storage";
import { rpcBuyProduct, rpcRequestTopup, walletErrorMessage } from "@/lib/wallet";

function back(path: string, kind: "ok" | "err", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(message)}`);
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
    try {
      // Payment proofs go to the private farha-pied bucket (admin-only access).
      const uploaded = await uploadAndRecordImage({ userId: user.id, file, purpose: "payment_proof" });
      proofUrl = uploaded.url;
    } catch {
      back("/wallet", "err", "تعذر رفع إثبات الدفع. تأكد أن الملف صورة صحيحة.");
    }
  }

  try {
    const result = await rpcRequestTopup(user.id, parsed.data.amount, parsed.data.method, parsed.data.reference, proofUrl);
    revalidateTag(`wallet:${user.id}`, "max");
    revalidateTag("admin:topups", "max");
    back("/wallet", "ok", `تم إرسال طلب الشحن رقم ${String(result?.request_id ?? "").slice(0, 8)} للمراجعة.`);
  } catch (error) {
    back("/wallet", "err", walletErrorMessage(error));
  }
}

/** Customer: buy with wallet balance. Price is resolved by buy_product() in SQL. */
export async function buyWithWalletAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  const productId = String(fd.get("productId") ?? "");
  const idempotencyKey = String(fd.get("idempotencyKey") ?? "");
  const slug = String(fd.get("slug") ?? "");
  const path = slug ? `/marketplace/${slug}` : "/marketplace";
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);

  const parsed = buySchema.safeParse({ productId, idempotencyKey });
  if (!parsed.success) back(path, "err", firstZodError(parsed.error));

  const limit = await checkRateLimit("buy", user.id);
  if (!limit.allowed) back(path, "err", "محاولات شراء كثيرة. انتظر شوية وجرّب تاني.");

  try {
    const result = await rpcBuyProduct(user.id, parsed.data.productId, parsed.data.idempotencyKey);
    revalidateTag(`wallet:${user.id}`, "max");
    revalidateTag("orders", "max");
    const suffix = result?.replayed ? " (تمت إضافة الطلب مرة واحدة فقط)" : "";
    redirect(`/orders/${result.order_number}${result?.replayed ? "" : "?ok=" + encodeURIComponent(`تم الشراء من رصيدك${suffix}`)}`);
  } catch (error) {
    // Next.js redirect() throws; let it bubble.
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    back(path, "err", walletErrorMessage(error));
  }
}
