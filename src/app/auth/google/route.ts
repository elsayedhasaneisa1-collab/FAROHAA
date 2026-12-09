import { NextResponse } from "next/server";
import { getAppOrigin } from "@/lib/queries";
import { createOAuthClient, safeNext } from "@/lib/supabase/oauth";
import { isSupabaseAuthEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Starts "Sign in with Google" through Supabase Auth. The provider must be enabled in the
// Supabase dashboard, and <origin>/auth/callback must be listed in the allowed Redirect URLs.
export async function GET(request: Request) {
  const origin = await getAppOrigin();
  const fail = () => NextResponse.redirect(new URL("/login?error=google", origin));
  if (!isSupabaseAuthEnabled()) return fail();

  const next = safeNext(new URL(request.url).searchParams.get("next"));
  const redirectTo = `${origin}/auth/callback${next === "/dashboard" ? "" : `?next=${encodeURIComponent(next)}`}`;

  try {
    const { client, persist } = await createOAuthClient();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } },
    });
    if (error || !data.url) return fail();
    await persist(); // keep the PKCE verifier for the callback
    return NextResponse.redirect(data.url);
  } catch {
    return fail();
  }
}
