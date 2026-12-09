import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getCurrentUser } from "@/lib/auth";
import { isSupabaseAuthEnabled } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "إنشاء حساب",
};

export default async function SignupPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return <AuthForm mode="signup" googleEnabled={isSupabaseAuthEnabled()} />;
}
