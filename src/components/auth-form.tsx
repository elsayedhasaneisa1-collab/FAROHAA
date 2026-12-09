"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ArrowLeft, Gift } from "lucide-react";
import { logInAction, signUpAction } from "@/app/actions";
import { Chip, Logo } from "@/components/ui";
import { playSound } from "@/lib/sound";

function safeNext(raw: string | null): string {
  if (!raw) return "/dashboard";
  const value = raw.trim();
  if (!value.startsWith("/dashboard") || value.startsWith("//") || value.includes("\\")) return "/dashboard";
  if (/[\r\n\0]/.test(value) || value.length > 300) return "/dashboard";
  const rest = value.slice("/dashboard".length);
  if (rest && !rest.startsWith("/") && !rest.startsWith("?")) return "/dashboard";
  return value;
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const search = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const isSignup = mode === "signup";
  const destination = safeNext(search.get("next"));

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
          <h2 className="font-display text-[clamp(2.8rem,5vw,4.6rem)] leading-[1.05]">أحلى هدية؟<br /><span className="squiggle">اللي شبهك.</span></h2>
          <p className="mt-6 text-lg leading-9 text-paper/75">لأن أجمل مفاجأة مش اللي صرفت عليها أكتر... اللي فكرت فيها بحب أكتر. ابدأ هديتك الأولى مجاناً.</p>
        </div>
        <div className="relative mx-auto w-full max-w-sm">
          <div className="card -rotate-6 bg-lilac p-8 text-ink"><span className="text-5xl">💌</span><p className="mt-5 font-display text-3xl leading-tight">في حد محظوظ جداً إنه في حياتك.</p><p className="mt-4 text-sm font-bold">— ابعتله الكلمتين دول</p></div>
          <div className="absolute -bottom-5 -end-5 rotate-12 rounded-2xl border-2 border-ink bg-lime p-4 text-ink shadow-hard-sm"><Gift className="size-9" /></div>
        </div>
      </aside>

      <main className="flex min-h-screen min-w-0 items-center justify-center p-4 sm:p-10">
        <div className="w-full min-w-0 max-w-md">
          <Link href="/" className="inline-block"><Logo /></Link>
          <div className="card mt-7 p-5 sm:mt-8 sm:p-9">
            <Chip tone={isSignup ? "lime" : "lilac"}>{isSignup ? "حساب جديد · مجاناً" : "منوّرنا تاني"}</Chip>
            <h1 className="mt-4 font-display text-3xl leading-tight sm:text-4xl">{isSignup ? "مين مستني هديتك؟" : "أهلاً برجوعك"}</h1>
            <p className="mt-2 text-ink-soft">{isSignup ? "اعمل حساب في دقيقة وابدأ تصنع لحظة حلوة." : "هداياك مستنياك. ادخل وشوف مين فتحها."}</p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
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
                <input id="password" name="password" type="password" dir="ltr" className="field" placeholder={isSignup ? "8 حروف على الأقل" : "••••••••"} autoComplete={isSignup ? "new-password" : "current-password"} required minLength={isSignup ? 8 : 1} />
              </div>

              {error ? <p role="alert" className="rounded-2xl border-2 border-ink bg-flame/25 px-4 py-3 text-sm font-bold leading-6">{error}</p> : null}

              <button type="submit" disabled={pending} className="btn btn-flame btn-lg w-full">
                {pending ? "لحظة..." : isSignup ? "أنشئ حسابي مجاناً" : "دخول لهداياي"}
                <ArrowLeft className="size-5 shrink-0" />
              </button>
            </form>

            <p className="mt-6 text-center text-sm font-semibold text-ink-soft">
              {isSignup ? "عندك حساب بالفعل؟" : "لسه معندكش حساب؟"}{" "}
              <Link
                href={`${isSignup ? "/login" : "/signup"}${search.get("next") ? `?next=${encodeURIComponent(destination)}` : ""}`}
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
