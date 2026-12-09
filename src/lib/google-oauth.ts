import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { isSupabaseAuthEnabled } from "@/lib/supabase/config";
import { sanitizeAuthMode, sanitizeNextPath } from "@/lib/oauth-shared";

// =============================================================================
// Server-Only Google OAuth 2.0 Helper (Supabase Auth + Direct OIDC with PKCE)
// =============================================================================

export type GoogleAuthMode = "supabase" | "direct" | "disabled";

export const GOOGLE_OAUTH_COOKIE = "farha_google_oauth";
export const GOOGLE_OAUTH_COOKIE_MAX_AGE = 600; // 10 minutes

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getDirectGoogleConfig(): { clientId: string; clientSecret: string } | null {
  if (typeof window !== "undefined") {
    throw new Error("Google OAuth client secret must never be accessed in the browser");
  }
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

/**
 * Resolves the active Google OAuth strategy:
 *   1. "supabase" when Supabase Auth is configured (uses Supabase's Google provider).
 *   2. "direct"   when GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET are set with local DB sessions.
 *   3. "disabled" when neither is configured or GOOGLE_AUTH_ENABLED=false.
 */
export function getGoogleAuthMode(): GoogleAuthMode {
  if (process.env.GOOGLE_AUTH_ENABLED?.trim().toLowerCase() === "false") {
    return "disabled";
  }
  if (isSupabaseAuthEnabled()) {
    return "supabase";
  }
  if (getDirectGoogleConfig() !== null) {
    return "direct";
  }
  return "disabled";
}

export function buildGooglePkce(): { state: string; codeVerifier: string; codeChallenge: string } {
  const state = randomBytes(24).toString("base64url");
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  return { state, codeVerifier, codeChallenge };
}

export type GoogleOAuthCookiePayload = {
  state: string;
  codeVerifier: string;
  next: string;
  mode: "login" | "signup";
};

export function encodeOAuthCookie(payload: GoogleOAuthCookiePayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeOAuthCookie(raw: string | undefined): GoogleOAuthCookiePayload | null {
  if (!raw || raw.length > 1024) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<GoogleOAuthCookiePayload>;
    if (typeof parsed.state !== "string" || parsed.state.length < 16) return null;
    if (typeof parsed.codeVerifier !== "string" || parsed.codeVerifier.length < 24) return null;
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      next: sanitizeNextPath(parsed.next),
      mode: sanitizeAuthMode(parsed.mode),
    };
  } catch {
    return null;
  }
}

export function verifyOAuthState(expected: string, actual: string | null): boolean {
  if (!actual || expected.length !== actual.length) return false;
  return timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(actual, "utf8"));
}

export function buildDirectGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.href;
}

export type VerifiedGoogleProfile = {
  email: string;
  name: string;
  avatarUrl: string;
  emailVerified: boolean;
};

export async function exchangeDirectGoogleCode(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<VerifiedGoogleProfile | null> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
    code_verifier: params.codeVerifier,
  });

  const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });

  if (!tokenRes.ok) return null;
  const tokenData = (await tokenRes.json().catch(() => null)) as { access_token?: unknown } | null;
  if (!tokenData || typeof tokenData.access_token !== "string" || !tokenData.access_token) {
    return null;
  }

  const profileRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });

  if (!profileRes.ok) return null;
  const profile = (await profileRes.json().catch(() => null)) as {
    email?: unknown;
    email_verified?: unknown;
    name?: unknown;
    given_name?: unknown;
    picture?: unknown;
  } | null;

  if (!profile || typeof profile.email !== "string") return null;
  const email = profile.email.trim().toLowerCase().slice(0, 120);
  if (!EMAIL_PATTERN.test(email)) return null;

  const rawName =
    typeof profile.name === "string" && profile.name.trim()
      ? profile.name.trim()
      : typeof profile.given_name === "string" && profile.given_name.trim()
        ? profile.given_name.trim()
        : email.split("@")[0] || "مستخدم";

  const avatarUrl = typeof profile.picture === "string" ? profile.picture.trim() : "";

  return {
    email,
    name: rawName.slice(0, 60),
    avatarUrl,
    emailVerified: profile.email_verified === true,
  };
}

export function buildAuthErrorRedirect(
  origin: string,
  mode: "login" | "signup",
  errorCode: string,
  next?: string,
): string {
  const url = new URL(`/${mode}`, origin);
  url.searchParams.set("error", errorCode);
  const safeNext = sanitizeNextPath(next);
  if (safeNext !== "/dashboard") {
    url.searchParams.set("next", safeNext);
  }
  return url.href;
}
