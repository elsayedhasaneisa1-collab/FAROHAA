// Client-safe helpers and localized error messages for Google OAuth sign-in / sign-up.

export const GOOGLE_OAUTH_ERRORS: Record<string, string> = {
  not_configured:
    "تسجيل الدخول بجوجل غير مفعّل في إعدادات الخادم بعد. أضف مفاتيح Supabase أو Google OAuth أولاً.",
  cancelled: "تم إلغاء تسجيل الدخول بحساب جوجل.",
  invalid_state: "انتهت صلاحية طلب تسجيل الدخول بجوجل. حاول مرة أخرى.",
  unverified_email: "يرجى استخدام حساب جوجل ببريد إلكتروني مؤكد.",
  inactive: "هذا الحساب غير مفعّل حالياً.",
  missing_code: "رابط العودة من جوجل غير مكتمل. حاول تسجيل الدخول مرة أخرى.",
  oauth_failed: "تعذر إتمام تسجيل الدخول بجوجل حالياً. حاول مرة أخرى.",
};

/** Strictly restricts post-login redirects to safe relative /dashboard paths. */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "/dashboard";
  const value = raw.trim();
  if (!value || value.length > 300) return "/dashboard";
  if (!value.startsWith("/dashboard") || value.startsWith("//") || value.includes("\\")) {
    return "/dashboard";
  }
  if (/[\r\n\0]/.test(value)) return "/dashboard";
  // Allow exact /dashboard or /dashboard/... or /dashboard?...
  const afterPrefix = value.slice("/dashboard".length);
  if (afterPrefix && !afterPrefix.startsWith("/") && !afterPrefix.startsWith("?")) {
    return "/dashboard";
  }
  return value;
}

export function sanitizeAuthMode(raw: string | null | undefined): "login" | "signup" {
  return raw === "signup" ? "signup" : "login";
}
