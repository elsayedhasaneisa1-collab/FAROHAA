import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { getCurrentUser } from "@/lib/auth";
import { safeDashboardDestination } from "@/lib/safe-navigation";

export const metadata: Metadata = {
  title: "إنشاء حساب",
};

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ next }, user] = await Promise.all([searchParams, getCurrentUser()]);
  if (user) redirect(safeDashboardDestination(next));

  return (
    <Suspense>
      <AuthForm mode="signup" />
    </Suspense>
  );
}
