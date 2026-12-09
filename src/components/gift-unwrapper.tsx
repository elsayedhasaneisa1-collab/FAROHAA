"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { ArrowUpLeft, Gift, Heart, Lock, Send, Sparkles } from "lucide-react";
import { openGiftAction, reactToGiftAction } from "@/app/gift-actions";
import { Burst } from "@/components/motion";
import { InstallButton } from "@/components/pwa";
import { SoundToggle } from "@/components/sound-provider";
import { TemplateStage } from "@/components/gift-stages";
import { Logo } from "@/components/ui";
import { playSound } from "@/lib/sound";
import { REACTIONS } from "@/lib/gifts";
import { getTemplate, type EffectId, type GiftConfig } from "@/lib/templates";

type GiftPayload = {
  token: string;
  template: string;
  config?: GiftConfig | null;
  recipientName: string;
  senderName: string;
  occasion: string;
  effect: string;
  unlockAt: string | null;
  lockedInitially: boolean;
};

type Surprise = { message: string; surpriseUrl: string };
type Parts = { d: number; h: number; m: number; s: number };

const pad = (n: number) => String(n).padStart(2, "0");
const unlockFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "full", timeStyle: "short" });

function Countdown({ parts, label }: { parts: Parts | null; label: string }) {
  const units = [["d", "يوم"], ["h", "ساعة"], ["m", "دقيقة"], ["s", "ثانية"]] as const;
  return (
    <div className="mt-9">
      <div className="flex justify-center gap-2 sm:gap-3">
        {units.map(([key, unit]) => (
          <div key={key} className="card w-[4.6rem] overflow-hidden bg-white px-2 py-3 sm:w-24">
            <span key={parts ? parts[key] : "x"} className="tick block font-display text-4xl leading-none tabular-nums sm:text-5xl">
              {parts ? pad(parts[key]) : "--"}
            </span>
            <span className="mt-2 block text-xs font-bold text-ink-soft">{unit}</span>
          </div>
        ))}
      </div>
      {label ? <p className="mt-4 text-sm font-bold">هتتفتح {label}</p> : null}
    </div>
  );
}

function ReactionPanel({ token, senderName }: { token: string; senderName: string }) {
  const [reaction, setReaction] = useState("");
  const [reply, setReply] = useState("");
  const [sent, setSent] = useState(false);
  const [fire, setFire] = useState(0);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function send() {
    if (!reaction) {
      setError("اختار رد فعل الأول 🙂");
      playSound("error");
      return;
    }
    setError("");
    startTransition(async () => {
      const result = await reactToGiftAction(token, reaction, reply);
      if (!result.ok) {
        setError(result.error);
        playSound("error");
        return;
      }
      setSent(true);
      setFire((f) => f + 1);
      playSound("success");
    });
  }

  return (
    <div className="card rise-in relative mt-8 bg-white p-6 text-center" style={{ animationDelay: "750ms" }}>
      <Burst fire={fire} effect="hearts" count={22} spread={0.6} />
      {sent ? (
        <div className="rise-in">
          <p className="text-5xl">{reaction}</p>
          <p className="mt-3 font-display text-2xl">وصل ردّك لـ {senderName} ♥</p>
          <p className="mt-1 text-sm font-semibold text-ink-soft">هيشوفه في لوحة التحكم بتاعته.</p>
        </div>
      ) : (
        <>
          <p className="font-display text-2xl">قول لـ {senderName} الهدية عملت فيك إيه</p>
          <div className="mt-5 flex justify-center gap-2 sm:gap-3">
            {REACTIONS.map((item) => (
              <button
                key={item}
                type="button"
                data-sound="pop"
                onClick={() => setReaction(item)}
                aria-pressed={reaction === item}
                aria-label={`رد فعل ${item}`}
                className={`grid size-12 place-items-center rounded-2xl border-2 border-ink text-2xl transition duration-200 active:scale-90 sm:size-14 sm:text-3xl ${
                  reaction === item ? "-rotate-6 scale-110 bg-lime shadow-hard-sm" : "bg-white hover:-translate-y-1"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <textarea value={reply} onChange={(e) => setReply(e.target.value)} maxLength={280} placeholder="اكتب رد صغير (اختياري)..." className="field mt-5 min-h-24 resize-none text-start leading-7" />
          {error ? <p role="alert" className="mt-3 rounded-xl border-2 border-ink bg-flame/25 px-3 py-2 text-sm font-bold">{error}</p> : null}
          <button type="button" data-sound="send" onClick={send} disabled={pending} className="btn btn-flame mt-4">
            {pending ? "بنبعت..." : "ابعت ردّي"} <Send className="size-4" />
          </button>
        </>
      )}
    </div>
  );
}

export function GiftUnwrapper({ gift }: { gift: GiftPayload }) {
  const template = getTemplate(gift.template);
  const unlockMs = gift.unlockAt ? new Date(gift.unlockAt).getTime() : 0;
  const [now, setNow] = useState<number | null>(null);
  const [stage, setStage] = useState<"idle" | "opening" | "open">("idle");
  const [surprise, setSurprise] = useState<Surprise | null>(null);
  const [fire, setFire] = useState(0);
  const [burstEffect, setBurstEffect] = useState<EffectId>(template.effect);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!unlockMs) return;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [unlockMs]);

  const locked = unlockMs > 0 && (now === null ? gift.lockedInitially : now < unlockMs);
  const left = locked && now !== null ? Math.max(0, unlockMs - now) : null;
  const parts: Parts | null =
    left === null ? null : { d: Math.floor(left / 86400000), h: Math.floor(left / 3600000) % 24, m: Math.floor(left / 60000) % 60, s: Math.floor(left / 1000) % 60 };

  function celebrate(effect?: EffectId) {
    if (effect) setBurstEffect(effect);
    setFire((f) => f + 1);
  }

  function open() {
    if (locked || pending || stage !== "idle") return;
    setError("");
    startTransition(async () => {
      const result = await openGiftAction(gift.token);
      if (!result.ok) {
        setError(result.error);
        playSound("error");
        return;
      }
      setBurstEffect(template.effect);
      setStage("opening");
      setFire((f) => f + 1);
      playSound("open");
      await new Promise((resolve) => window.setTimeout(resolve, 650));
      setSurprise({ message: result.message, surpriseUrl: result.surpriseUrl });
      setStage("open");
      setFire((f) => f + 1);
    });
  }

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden px-5 py-8 transition-[background] duration-700" style={{ background: template.pageBg }}>
      <Burst fire={fire} effect={burstEffect} fixed count={stage === "open" ? 60 : 36} />
      <div className="absolute -end-24 -top-24 size-72 rounded-full border-2 border-ink bg-white/20" />
      <span className="spin-slow absolute start-8 top-36 font-display text-7xl text-flame">✳</span>
      <span className="float-soft absolute end-10 bottom-28 font-display text-8xl text-ink/20">✦</span>

      <div className="relative mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <Link href="/"><Logo swing /></Link>
        <SoundToggle compact className="grid size-10 place-items-center rounded-full border-2 border-ink bg-white shadow-hard-sm" />
      </div>

      <div className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center py-12 text-center">
        {stage !== "open" ? (
          <div key={locked ? "locked" : "ready"} className="rise-in flex flex-col items-center">
            <span className="chip bg-white">
              {locked ? <>⏳ مفاجأة بميعاد</> : <><Sparkles className="size-4" /> رسالة مخصوصة ليك · قالب {template.name}</>}
            </span>
            <h1 className="mt-7 font-display text-[clamp(2.6rem,6vw,5rem)] leading-[1.05]">
              يا {gift.recipientName}،<br />
              {locked ? "هديتك لسه بتتغلّف!" : template.closedCta}
            </h1>
            <p className="mt-4 text-lg font-semibold text-ink-soft">من {gift.senderName}، علشان {gift.occasion}</p>

            {locked ? <Countdown parts={parts} label={now !== null ? unlockFormat.format(new Date(unlockMs)) : ""} /> : null}

            <button
              type="button"
              data-sound="none"
              onClick={open}
              disabled={locked || pending}
              aria-label={locked ? "الهدية لسه مقفولة" : template.closedCta}
              className={`relative mt-12 grid h-56 w-60 place-items-center rounded-[2.5rem] border-[3px] border-ink shadow-hard-lg transition sm:h-64 sm:w-72 ${
                stage === "opening" ? "animate-box-pop" : locked ? "-rotate-6 cursor-not-allowed" : "animate-wiggle cursor-pointer hover:scale-[1.03]"
              }`}
              style={{ backgroundColor: template.primary }}
            >
              <span className="text-[6.5rem] leading-none drop-shadow-[0_5px_0_rgba(21,19,17,0.28)]">{template.emoji}</span>
              {locked ? (
                <span className="absolute -end-4 -top-4 z-10 grid size-14 place-items-center rounded-full border-2 border-ink bg-lime shadow-hard-sm">
                  <Lock className="size-6" />
                </span>
              ) : null}
            </button>

            {locked ? (
              <p className="mt-10 max-w-sm font-bold text-ink-soft">الهدية هتبقى جاهزة أول ما العدّاد يخلص. خليك قريب 👀</p>
            ) : (
              <span className="pulse-ring mt-10 inline-flex rounded-full">
                <button type="button" data-sound="none" onClick={open} disabled={pending} className="btn btn-ink btn-lg">
                  {pending ? "بنفتح هديتك..." : "اضغط وافتح المفاجأة"} <Gift className="size-5" />
                </button>
              </span>
            )}
            {error ? <p role="alert" className="mt-5 rounded-2xl border-2 border-ink bg-white px-4 py-3 text-sm font-bold">{error}</p> : null}

            <div className="mt-10 flex flex-col items-center gap-3">
              <InstallButton label="ثبّت الهدية كتطبيق على موبايلك" className="btn btn-white btn-sm" />
              <InstallButton showIosHint className="hidden" />
            </div>
          </div>
        ) : surprise ? (
          <div className="w-full">
            <span className="chip rise-in bg-white">{gift.occasion} ♥ · {template.name}</span>

            <div className="rise-in mt-6">
              <TemplateStage templateId={gift.template} config={gift.config} celebrate={celebrate} />
              <p className="mt-1 text-xs font-bold text-ink-soft/80">{template.stageHint}</p>
            </div>

            <div className="card gift-card-pattern rise-in mt-6 bg-white p-7 sm:p-10" style={{ animationDelay: "120ms" }}>
              <span className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl border-2 border-ink text-3xl" style={{ background: template.pageBg }}>{template.emoji}</span>
              <p className="rise-in font-display text-3xl sm:text-4xl" style={{ animationDelay: "200ms" }}>إلى {gift.recipientName}،</p>
              <p className="rise-in mt-6 whitespace-pre-wrap break-words text-xl leading-10 text-ink-soft sm:text-2xl" style={{ animationDelay: "360ms" }}>
                {surprise.message}
              </p>
              {surprise.surpriseUrl ? (
                <span className="rise-in mt-8 inline-block" style={{ animationDelay: "520ms" }}>
                  <span className="pulse-ring inline-flex rounded-full">
                    <a href={surprise.surpriseUrl} target="_blank" rel="noopener noreferrer" data-sound="send" className="btn btn-flame btn-lg">
                      ولسه في مفاجأة ليك! <ArrowUpLeft className="size-5" />
                    </a>
                  </span>
                </span>
              ) : null}
              <div className="mt-10 flex items-center justify-between border-t-2 border-dashed border-ink pt-6">
                <span className="font-display text-2xl">فرحة ديجيتال</span>
                <span className="flex items-center gap-1 font-bold">من {gift.senderName} <Heart className="size-4 fill-flame" /></span>
              </div>
            </div>

            <ReactionPanel token={gift.token} senderName={gift.senderName} />

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/dashboard/new" className="btn btn-white">ردّها بهدية على ذوقك <ArrowUpLeft className="size-4" /></Link>
              <InstallButton label="ثبّت الهدية كتطبيق" className="btn btn-lime" />
            </div>
          </div>
        ) : null}
      </div>

      <p className="relative text-center text-xs font-bold text-ink-soft">اتعملت بحب على فرحة ديجيتال · هدايا رقمية بطريقتك</p>
    </main>
  );
}
