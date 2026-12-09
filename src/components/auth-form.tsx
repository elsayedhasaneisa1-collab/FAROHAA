"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ArrowLeft, Gift, Heart, Sparkles } from "lucide-react";
import { logInAction, signUpAction } from "@/app/actions";
import { Chip, Logo } from "@/components/ui";
import { playSound } from "@/lib/sound";

export function AuthForm({ mode, googleEnabled = false }: { mode: "login" | "signup"; googleEnabled?: boolean }) {
  const router = useRouter();
  const search = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const isSignup = mode === "signup";
  const next = search.get("next");
  const destination = next?.startsWith("/dashboard") ? next : "/dashboard";
  const googleError = search.get("error") === "google";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = { name: String(form.get("name") ?? ""), email: String(form.get("email") ?? ""), password: String(form.get("password") ?? "") };
    setError(null);
    startTransition(async () => {
      const result = isSignup ? await signUpAction(payload) : await logInAction(payload);
      if (!result.ok) { setError(result.error); playSound("error"); return; }
      playSound("success");
      router.push(destination);
      router.refresh();
    });
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden border-e-2 border-ink bg-ink p-10 text-paper lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -end-24 -top-24 size-96 rounded-full bg-flame" /><div className="absolute -start-16 bottom-10 size-56 rounded-full border-2 border-paper/20" />
        <div className="relative"><Link href="/"><Logo className="text-paper" /></Link></div>
        <div className="relative max-w-lg"><h2 className="font-display text-[clamp(2.8rem,5vw,4.6rem)] leading-[1.05]">أحلى هدية؟<br /><span className="squiggle">اللي شبهك.</span></h2><p className="mt-6 text-lg leading-9 text-paper/75">لأن أجمل مفاجأة مش اللي صرفت عليها أكتر... اللي فكرت فيها بحب أكتر. ابدأ هديتك الأولى مجاناً.</p></div>
        <div className="relative mx-auto w-full max-w-sm"><div className="card -rotate-6 bg-lilac p-8 text-ink"><span className="text-5xl">💌</span><p className="mt-5 font-display text-3xl leading-tight">في حد محظوظ جداً إنه في حياتك.</p><p className="mt-4 text-sm font-bold">— ابعتله الكلمتين دول</p></div><div className="absolute -bottom-5 -end-5 rotate-12 rounded-2xl border-2 border-ink bg-lime p-4 text-ink shadow-hard-sm"><Gift className="size-9" /></div></div>
      </aside>
      <main className="flex min-h-screen items-center justify-center p-6 sm:p-10"><div className="w-full max-w-md"><Link href="/" className="inline-block"><Logo /></Link><div className="card mt-8 p-7 sm:p-9"><Chip tone={isSignup ? "lime" : "lilac"}>{isSignup ? "حساب جديد · مجاناً" : "منوّرنا تاني"}</Chip><h1 className="mt-4 font-display text-4xl leading-tight">{isSignup ? "مين مستني هديتك؟" : "أهلاً برجوعك"}</h1><p className="mt-2 text-ink-soft">{isSignup ? "اعمل حساب في دقيقة وابدأ تصنع لحظة حلوة." : "هداياك مستنياك. ادخل وشوف مين فتحها."}</p>
        {googleError ? <p role="alert" className="mt-4 rounded-2xl border-2 border-ink bg-flame/25 px-4 py-3 text-sm font-bold">تعذّر الدخول بحساب Google. جرّب تاني أو كمّل بالإيميل.</p> : null}
        {googleEnabled ? (
          <div className="mt-6">
            <a href={`/auth/google${next ? `?next=${encodeURIComponent(destination)}` : ""}`} data-sound="send" className="btn btn-white w-full">
              <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v2.98h3.86c2.26-2.09 3.56-5.17 3.56-8.8z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-2.98c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.27 14.31c-.24-.72-.38-1.49-.38-2.31s.14-1.59.38-2.31V6.6H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.4l3.98-3.09z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.6l3.98 3.09c.95-2.85 3.6-4.94 6.73-4.94z" />
              </svg>
              {isSignup ? "إنشاء حساب بحساب Google" : "الدخول بحساب Google"}
            </a>
            <div className="my-5 flex items-center gap-3 text-xs font-bold text-muted">
              <span className="h-[2px] flex-1 bg-ink/20" /> أو بالإيميل <span className="h-[2px] flex-1 bg-ink/20" />
            </div>
          </div>
        ) : null}
        <form onSubmit={handleSubmit} className={`${googleEnabled ? "mt-1" : "mt-7"} space-y-4`}>{isSignup ? <div><label className="label" htmlFor="name">اسمك</label><input id="name" name="name" className="field" placeholder="مثال: ليلى حسن" autoComplete="name" required minLength={2} maxLength={60} /></div> : null}<div><label className="label" htmlFor="email">الإيميل</label><input id="email" name="email" type="email" dir="ltr" className="field" placeholder="you@example.com" autoComplete="email" required /></div><div><label className="label" htmlFor="password">الباسورد</label><input id="password" name="password" type="password" dir="ltr" className="field" placeholder={isSignup ? "8 حروف على الأقل" : "••••••••"} autoComplete={isSignup ? "new-password" : "current-password"} required minLength={isSignup ? 8 : 1} /></div>{error ? <p role="alert" className="rounded-2xl border-2 border-ink bg-flame/25 px-4 py-3 text-sm font-bold">{error}</p> : null}<button type="submit" disabled={pending} className="btn btn-flame btn-lg w-full">{pending ? "لحظة..." : isSignup ? "أنشئ حسابي مجاناً" : "دخول لهداياي"}<ArrowLeft className="size-5" /></button></form>
        <p className="mt-6 text-center text-sm font-semibold text-ink-soft">{isSignup ? "عندك حساب بالفعل؟" : "لسه معندكش حساب؟"} <Link href={`${isSignup ? "/login" : "/signup"}${next ? `?next=${encodeURIComponent(destination)}` : ""}`} className="font-bold text-ink underline decoration-flame decoration-2 underline-offset-4">{isSignup ? "سجّل دخول" : "أنشئ حساب مجاني"}</Link></p></div></div></main>
    </div>
  );
}
