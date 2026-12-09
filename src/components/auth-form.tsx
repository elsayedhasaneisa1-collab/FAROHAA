"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ArrowLeft, Gift } from "lucide-react";
import { logInAction, signUpAction } from "@/app/actions";
import { Chip, Logo } from "@/components/ui";
import { GOOGLE_OAUTH_ERRORS, sanitizeNextPath } from "@/lib/oauth-shared";
import { playSound } from "@/lib/sound";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-5.01Z"
      />
    </svg>
  );
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const search = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [googlePending, setGooglePending] = useState(false);
  const [pending, startTransition] = useTransition();

  const isSignup = mode === "signup";
  const next = search.get("next");
  const destination = sanitizeNextPath(next);
  const queryErrorCode = search.get("error");
  const queryError = queryErrorCode ? (GOOGLE_OAUTH_ERRORS[queryErrorCode] ?? GOOGLE_OAUTH_ERRORS.oauth_failed) : null;
  const displayedError = error ?? queryError;
  const busy = pending || googlePending;

  function handleGoogleSubmit(event: FormEvent<HTMLFormElement>) {
    if (busy) {
      event.preventDefault();
      return;
    }
    setError(null);
    setGooglePending(true);
    playSound("pop");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    };
    setError(null);
    startTransition(async () => {
      const result = isSignup ? await signUpAction(payload) : await logInAction(payload);
      if (!result.ok) {
        setError(result.error);
        playSound("error");
        return;
      }
      playSound("success");
      router.push(destination);
      router.refresh();
    });
  }

  return (
    <div className="grid min-h-screen w-full overflow-x-clip lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden border-e-2 border-ink bg-ink p-10 text-paper lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -end-24 -top-24 size-96 rounded-full bg-flame" />
        <div className="absolute -start-16 bottom-10 size-56 rounded-full border-2 border-paper/20" />
        <div className="relative"><Link href="/"><Logo className="text-paper" /></Link></div>
        <div className="relative max-w-lg">
          <h2 className="font-display text-[clamp(2.8rem,5vw,4.6rem)] leading-[1.05]">
            أحلى هدية؟<br /><span className="squiggle">اللي شبهك.</span>
          </h2>
          <p className="mt-6 text-lg leading-9 text-paper/75">
            لأن أجمل مفاجأة مش اللي صرفت عليها أكتر... اللي فكرت فيها بحب أكتر. ابدأ هديتك الأولى مجاناً.
          </p>
        </div>
        <div className="relative mx-auto w-full max-w-sm">
          <div className="card -rotate-6 bg-lilac p-8 text-ink">
            <span className="text-5xl">💌</span>
            <p className="mt-5 font-display text-3xl leading-tight">في حد محظوظ جداً إنه في حياتك.</p>
            <p className="mt-4 text-sm font-bold">— ابعتله الكلمتين دول</p>
          </div>
          <div className="absolute -bottom-5 -end-5 rotate-12 rounded-2xl border-2 border-ink bg-lime p-4 text-ink shadow-hard-sm">
            <Gift className="size-9" />
          </div>
        </div>
      </aside>

      <main className="flex min-h-screen min-w-0 items-center justify-center p-4 sm:p-10">
        <div className="w-full min-w-0 max-w-md">
          <Link href="/" className="inline-block"><Logo /></Link>
          <div className="card mt-7 p-5 sm:mt-8 sm:p-9">
            <Chip tone={isSignup ? "lime" : "lilac"}>{isSignup ? "حساب جديد · مجاناً" : "منوّرنا تاني"}</Chip>
            <h1 className="mt-4 font-display text-3xl leading-tight sm:text-4xl">
              {isSignup ? "مين مستني هديتك؟" : "أهلاً برجوعك"}
            </h1>
            <p className="mt-2 text-ink-soft">
              {isSignup ? "اعمل حساب في دقيقة وابدأ تصنع لحظة حلوة." : "هداياك مستنياك. ادخل وشوف مين فتحها."}
            </p>

            <form action="/api/auth/google" method="get" onSubmit={handleGoogleSubmit} className="mt-6">
              <input type="hidden" name="mode" value={mode} />
              <input type="hidden" name="next" value={destination} />
              <button
                type="submit"
                data-sound="none"
                disabled={pending}
                aria-busy={googlePending}
                className={`btn btn-white btn-lg w-full gap-3 ${googlePending ? "pointer-events-none opacity-60" : ""}`}
              >
                <GoogleIcon />
                <span>
                  {googlePending
                    ? "جاري التحويل لجوجل..."
                    : isSignup
                      ? "إنشاء حساب بجوجل"
                      : "تسجيل الدخول بجوجل"}
                </span>
              </button>
            </form>

            <div className="my-5 flex items-center gap-3" aria-hidden="true">
              <span className="h-[2px] flex-1 bg-ink/15" />
              <span className="text-xs font-bold text-muted">أو بالإيميل</span>
              <span className="h-[2px] flex-1 bg-ink/15" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {isSignup ? (
                <div>
                  <label className="label" htmlFor="name">اسمك</label>
                  <input id="name" name="name" className="field" placeholder="مثال: ليلى حسن" autoComplete="name" required minLength={2} maxLength={60} />
                </div>
              ) : null}
              <div>
                <label className="label" htmlFor="email">الإيميل</label>
                <input id="email" name="email" type="email" dir="ltr" className="field" placeholder="you@example.com" autoComplete="email" required />
              </div>
              <div>
                <label className="label" htmlFor="password">الباسورد</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  dir="ltr"
                  className="field"
                  placeholder={isSignup ? "8 حروف على الأقل" : "••••••••"}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  required
                  minLength={isSignup ? 8 : 1}
                />
              </div>

              {displayedError ? (
                <p role="alert" className="rounded-2xl border-2 border-ink bg-flame/25 px-4 py-3 text-sm font-bold leading-6">
                  {displayedError}
                </p>
              ) : null}

              <button type="submit" disabled={busy} className="btn btn-flame btn-lg w-full">
                {pending ? "لحظة..." : isSignup ? "أنشئ حسابي مجاناً" : "دخول لهداياي"}
                <ArrowLeft className="size-5 shrink-0" />
              </button>
            </form>

            <p className="mt-6 text-center text-sm font-semibold text-ink-soft">
              {isSignup ? "عندك حساب بالفعل؟" : "لسه معندكش حساب؟"}{" "}
              <Link
                href={`${isSignup ? "/login" : "/signup"}${next ? `?next=${encodeURIComponent(destination)}` : ""}`}
                className="font-bold text-ink underline decoration-flame decoration-2 underline-offset-4"
              >
                {isSignup ? "سجّل دخول" : "أنشئ حساب مجاني"}
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
