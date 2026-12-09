import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  GOOGLE_OAUTH_COOKIE,
  GOOGLE_OAUTH_COOKIE_MAX_AGE,
  buildAuthErrorRedirect,
  buildDirectGoogleAuthUrl,
  buildGooglePkce,
  encodeOAuthCookie,
  getDirectGoogleConfig,
  getGoogleAuthMode,
} from "@/lib/google-oauth";
import { sanitizeAuthMode, sanitizeNextPath } from "@/lib/oauth-shared";
import { getAppOrigin } from "@/lib/queries";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type CookieToSet = {
  name: string;
  value: string;
  options?: Parameters<NextResponse["cookies"]["set"]>[2];
};

/**
 * Initiates Google OAuth sign-in / sign-up.
 * - Uses Supabase Auth Google provider when Supabase Auth is configured.
 * - Falls back to direct Google OAuth 2.0 (with PKCE + state CSRF cookie) when
 *   GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.
 * - Redirects back cleanly with a localized error code if not yet configured.
 */
export async function GET(request: NextRequest) {
  const origin = await getAppOrigin();
  const authMode = sanitizeAuthMode(request.nextUrl.searchParams.get("mode"));
  const next = sanitizeNextPath(request.nextUrl.searchParams.get("next"));
  const strategy = getGoogleAuthMode();

  if (strategy === "supabase") {
    const config = getSupabasePublicConfig();
    if (!config) {
      return NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "not_configured", next));
    }

    const pendingCookies: CookieToSet[] = [];
    const supabase = createServerClient(config.url, config.anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          pendingCookies.push(...cookiesToSet);
        },
      },
    });

    const callbackUrl = new URL("/auth/callback", origin);
    callbackUrl.searchParams.set("next", next);
    callbackUrl.searchParams.set("mode", authMode);

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callbackUrl.href,
        queryParams: { prompt: "select_account" },
      },
    });

    if (error || !data.url) {
      return NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "oauth_failed", next));
    }

    const response = NextResponse.redirect(data.url);
    for (const { name, value, options } of pendingCookies) {
      response.cookies.set(name, value, options);
    }
    return response;
  }

  if (strategy === "direct") {
    const direct = getDirectGoogleConfig();
    if (!direct) {
      return NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "not_configured", next));
    }

    const { state, codeVerifier, codeChallenge } = buildGooglePkce();
    const redirectUri = `${origin}/auth/callback`;
    const authUrl = buildDirectGoogleAuthUrl({
      clientId: direct.clientId,
      redirectUri,
      state,
      codeChallenge,
    });

    const secure = process.env.COOKIE_SECURE === "true" || origin.startsWith("https://");
    const response = NextResponse.redirect(authUrl);
    response.cookies.set(
      GOOGLE_OAUTH_COOKIE,
      encodeOAuthCookie({ state, codeVerifier, next, mode: authMode }),
      {
        httpOnly: true,
        sameSite: "lax",
        secure,
        path: "/auth/callback",
        maxAge: GOOGLE_OAUTH_COOKIE_MAX_AGE,
      },
    );
    return response;
  }

  return NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "not_configured", next));
}
