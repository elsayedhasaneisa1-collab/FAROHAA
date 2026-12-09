import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  SESSION_COOKIE,
  issueSessionRecord,
  syncSupabaseUserProfile,
  upsertGoogleUserProfile,
} from "@/lib/auth";
import {
  GOOGLE_OAUTH_COOKIE,
  buildAuthErrorRedirect,
  decodeOAuthCookie,
  exchangeDirectGoogleCode,
  getDirectGoogleConfig,
  getGoogleAuthMode,
  verifyOAuthState,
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

function clearOAuthCookie(response: NextResponse, secure: boolean) {
  response.cookies.set(GOOGLE_OAUTH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/auth/callback",
    maxAge: 0,
  });
}

/**
 * Handles OAuth redirects from Google (either through Supabase Auth or direct Google OAuth 2.0).
 * Exchanges the authorization code server-side, syncs/creates public.users, and redirects safely.
 */
export async function GET(request: NextRequest) {
  const origin = await getAppOrigin();
  const secure = process.env.COOKIE_SECURE === "true" || origin.startsWith("https://");
  const params = request.nextUrl.searchParams;
  const stored = decodeOAuthCookie(request.cookies.get(GOOGLE_OAUTH_COOKIE)?.value);

  const authMode = stored?.mode ?? sanitizeAuthMode(params.get("mode"));
  const next = stored?.next ?? sanitizeNextPath(params.get("next"));

  const providerError = params.get("error");
  if (providerError) {
    const code = providerError === "access_denied" ? "cancelled" : "oauth_failed";
    const res = NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, code, next));
    clearOAuthCookie(res, secure);
    return res;
  }

  const code = params.get("code")?.trim() ?? "";
  if (!code) {
    const res = NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "missing_code", next));
    clearOAuthCookie(res, secure);
    return res;
  }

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

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      return NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "oauth_failed", next));
    }

    const profile = await syncSupabaseUserProfile(data.user);
    if (!profile) {
      await supabase.auth.signOut().catch(() => undefined);
      const res = NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "inactive", next));
      for (const { name, value, options } of pendingCookies) {
        res.cookies.set(name, value, options);
      }
      return res;
    }

    const response = NextResponse.redirect(new URL(next, origin));
    for (const { name, value, options } of pendingCookies) {
      response.cookies.set(name, value, options);
    }
    clearOAuthCookie(response, secure);
    return response;
  }

  if (strategy === "direct") {
    const direct = getDirectGoogleConfig();
    if (!direct) {
      const res = NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "not_configured", next));
      clearOAuthCookie(res, secure);
      return res;
    }

    const stateParam = params.get("state");
    if (!stored || !verifyOAuthState(stored.state, stateParam)) {
      const res = NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "invalid_state", next));
      clearOAuthCookie(res, secure);
      return res;
    }

    try {
      const googleProfile = await exchangeDirectGoogleCode({
        code,
        codeVerifier: stored.codeVerifier,
        redirectUri: `${origin}/auth/callback`,
        clientId: direct.clientId,
        clientSecret: direct.clientSecret,
      });

      if (!googleProfile) {
        const res = NextResponse.redirect(buildAuthErrorRedirect(origin, stored.mode, "oauth_failed", stored.next));
        clearOAuthCookie(res, secure);
        return res;
      }

      if (!googleProfile.emailVerified) {
        const res = NextResponse.redirect(buildAuthErrorRedirect(origin, stored.mode, "unverified_email", stored.next));
        clearOAuthCookie(res, secure);
        return res;
      }

      const user = await upsertGoogleUserProfile({
        email: googleProfile.email,
        name: googleProfile.name,
        avatarUrl: googleProfile.avatarUrl,
      });

      if (!user) {
        const res = NextResponse.redirect(buildAuthErrorRedirect(origin, stored.mode, "inactive", stored.next));
        clearOAuthCookie(res, secure);
        return res;
      }

      const { token, expiresAt } = await issueSessionRecord(user.id);
      const response = NextResponse.redirect(new URL(stored.next, origin));
      response.cookies.set(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure,
        path: "/",
        expires: expiresAt,
      });
      clearOAuthCookie(response, secure);
      return response;
    } catch {
      const res = NextResponse.redirect(buildAuthErrorRedirect(origin, stored.mode, "oauth_failed", stored.next));
      clearOAuthCookie(res, secure);
      return res;
    }
  }

  const res = NextResponse.redirect(buildAuthErrorRedirect(origin, authMode, "not_configured", next));
  clearOAuthCookie(res, secure);
  return res;
}
