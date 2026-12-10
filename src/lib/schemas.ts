import { z } from "zod";

/** Reusable primitives. Every server action validates input with these first. */
export const uuidSchema = z.string().uuid("معرّف غير صالح");
export const moneySchema = z
  .number()
  .refine((v) => Number(v) > 0, "المبلغ لازم يكون أكبر من صفر")
  .max(50000, "المبلغ أكبر من الحد المسموح")
  .refine((v) => Number.isFinite(v) && Math.abs(Math.round(v * 100) - v * 100) < 1e-6, "المبلغ لازم يكون بحد أقصى منزلتين عشريتين");

export const topupRequestSchema = z.object({
  amount: moneySchema,
  method: z.enum(["vodafone_cash", "instapay", "bank_transfer"]),
  reference: z.string().trim().min(4, "اكتب رقم عملية التحويل").max(120, "المرجع طويل جداً"),
  proofUrl: z.string().trim().max(500).optional().default(""),
});

export const adminTopupSchema = z.object({
  userEmail: z.string().trim().email("بريد إلكتروني غير صالح").max(160),
  amount: moneySchema,
  reference: z.string().trim().min(4).max(120),
  note: z.string().trim().max(300).optional().default(""),
});

export const adminAdjustSchema = z.object({
  userId: uuidSchema,
  amount: z.number()
    .refine((v) => Number.isFinite(v) && v !== 0, "المبلغ لا يكون صفراً")
    .refine((v) => Math.abs(v) <= 50000, "المبلغ أكبر من الحد المسموح")
    .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, "المبلغ لازم يكون بحد أقصى منزلتين عشريتين"),
  reference: z.string().trim().min(4).max(120),
  note: z.string().trim().min(5, "اكتب سبب التسوية").max(300),
});

export const reviewTopupSchema = z.object({
  requestId: uuidSchema,
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(300).optional().default(""),
});

export const setRoleSchema = z.object({
  userId: uuidSchema,
  role: z.enum(["admin", "seller", "customer"]),
});

export const buySchema = z.object({
  productId: uuidSchema,
  idempotencyKey: z.string().trim().min(8, "مفتاح غير صالح").max(100),
});

export const productSchema = z.object({
  title: z.string().trim().min(3, "اسم المنتج قصير").max(120),
  price: moneySchema,
  isOneTime: z.coerce.boolean().default(false),
  downloadFileUrl: z.string().trim().max(500).optional().default(""),
  baseTemplate: z.string().trim().max(40).optional().default("royal"),
});

export const priceUpdateSchema = z.object({
  productId: uuidSchema,
  price: moneySchema,
});

export const shopDecisionSchema = z.object({
  shopId: uuidSchema,
  approve: z.coerce.boolean(),
  note: z.string().trim().max(300).optional().default(""),
});

/** Turn a zod error into one short Arabic message. */
export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "بيانات غير صالحة";
}

/** Parse a user-entered decimal string into a number (or NaN when invalid). */
export function moneyFromInput(raw: unknown): number {
  const text = String(raw ?? "").trim().replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/g, ".");
  if (!/^-?\d{1,6}(\.\d{1,2})?$/.test(text)) return Number.NaN;
  return Number(text);
}
