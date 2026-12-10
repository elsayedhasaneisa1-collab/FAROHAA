"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw, Sparkles } from "lucide-react";
import { Burst } from "@/components/motion";
import { playSound } from "@/lib/sound";
import type { MemoryItem } from "@/lib/templates";
import { Photo, useFx, type TplProps } from "./shared";

const SCENES = ["الافتتاحية", "الرسالة", "الختام"];

function SceneControls({ step, onPick }: { step: number; onPick: (step: number) => void }) {
  return (
    <div className="mt-7 flex items-center justify-between gap-3">
      <button type="button" onClick={() => onPick(Math.max(0, step - 1))} disabled={step === 0} className="btn btn-white btn-sm">
        <ArrowRight className="size-4" /> السابق
      </button>
      <div role="group" aria-label="مشاهد الهدية" className="flex items-center gap-1.5">
        {SCENES.map((label, index) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            aria-pressed={step === index}
            onClick={() => onPick(index)}
            className={`h-2.5 rounded-full border border-ink transition-all duration-300 ${step === index ? "w-7 bg-flame" : "w-2.5 bg-white hover:bg-lime"}`}
          />
        ))}
      </div>
      <button type="button" onClick={() => onPick(Math.min(SCENES.length - 1, step + 1))} disabled={step === SCENES.length - 1} className="btn btn-white btn-sm">
        التالي <ArrowLeft className="size-4" />
      </button>
    </div>
  );
}

function CrescentMark({ accent }: { accent: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className="size-24 sm:size-32" fill="none">
      <path d="M78 14a48 48 0 1 0 29 83A43 43 0 0 1 78 14Z" fill={accent} stroke="#151311" strokeWidth="5" strokeLinejoin="round" />
      <path d="m28 17 4 9 9 4-9 4-4 9-4-9-9-4 9-4 4-9Zm67 20 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z" fill="#FF5A36" stroke="#151311" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function EidGiftTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [step, setStep] = useState(0);
  const fx = useFx("stars");
  const accent = config.themeAccent ?? "#D9FF4F";
  const photos = config.gallery ?? [];

  function move(next: number) {
    setStep(next);
    fx.pop(next === 2 ? "confetti" : "stars");
    playSound(next === 2 ? "success" : "tap");
  }

  return (
    <div className="relative w-full">
      <Burst fire={fx.fire} effect={fx.effect} count={34} />
      {step === 0 ? (
        <section className="scene-enter relative flex min-h-[580px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-ink p-6 text-center text-paper shadow-hard sm:p-10">
          <span className="pointer-events-none absolute -end-14 -top-12 size-44 rounded-full border-2 border-paper/15 bg-lilac/20" />
          <span className="pointer-events-none absolute -start-10 bottom-5 size-32 rounded-full border-2 border-paper/15 bg-flame/20" />
          <span className="chip relative bg-lime">فرحة العيد · هدية من القلب</span>
          <div className="relative mt-8 rounded-full border-2 border-paper/30 bg-white/5 p-5 shadow-hard-sm">
            <CrescentMark accent={accent} />
          </div>
          <p className="relative mt-7 text-sm font-black tracking-[.2em] text-paper/70">عِيدُك حكاية حلوة</p>
          <h2 className="relative mt-3 max-w-full break-words font-display text-[clamp(2.7rem,9vw,5rem)] leading-tight text-lime">
            يا {recipient || "أغلى الناس"}
          </h2>
          <p className="relative mt-4 max-w-md text-balance text-base font-semibold leading-8 text-paper/80 sm:text-lg">
            كل سنة بتعدّي وإنت بتخلّي العيد أحلى. عملت لك حاجة صغيرة من قلبي.
          </p>
          <button type="button" onClick={() => move(1)} className="btn btn-flame btn-lg relative mt-8">
            افتح تهنئتك <Sparkles className="size-5" />
          </button>
          <SceneControls step={step} onPick={move} />
        </section>
      ) : null}

      {step === 1 ? (
        <section className="scene-enter rounded-[2rem] border-2 border-ink bg-paper p-5 shadow-hard sm:p-9">
          <div className="mx-auto max-w-2xl text-center">
            <span className="chip bg-lilac">من {sender || "حد بيحبك"} · للعيد</span>
            <h2 className="mt-4 font-display text-3xl leading-tight sm:text-4xl">{config.headline || "العيد أحلى بيك"}</h2>
            <p className="mt-2 text-sm font-semibold text-ink-soft">{config.subtitle || "صور وحكايات صغيرة من ناس كبيرة في القلب."}</p>
          </div>
          <div className="mx-auto mt-6 grid max-w-2xl grid-cols-2 gap-3 sm:gap-4">
            <Photo src={config.photoUrl || photos[0]?.url} alt={photos[0]?.caption ?? ""} emoji="🌙" className="col-span-2 aspect-[16/9] overflow-hidden rounded-2xl border-2 border-ink shadow-hard-sm" />
            {photos.slice(1, 3).map((photo, index) => (
              <Photo key={photo.id || index} src={photo.url} alt={photo.caption ?? ""} emoji={index === 0 ? "🎁" : "✨"} className="aspect-square overflow-hidden rounded-2xl border-2 border-ink shadow-hard-sm" />
            ))}
          </div>
          <p className="mx-auto mt-6 max-w-2xl whitespace-pre-wrap break-words text-balance text-center text-lg font-semibold leading-9 text-ink-soft sm:text-xl">
            {message}
          </p>
          <div className="mx-auto mt-5 flex max-w-2xl items-center justify-center gap-3" style={{ color: accent }}>
            <span className="h-px w-12 bg-ink/30" />
            <span className="font-display text-xl">{sender || "من يحبك"}</span>
            <span className="h-px w-12 bg-ink/30" />
          </div>
          <SceneControls step={step} onPick={move} />
        </section>
      ) : null}

      {step === 2 ? (
        <section className="scene-enter relative flex min-h-[520px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-lime p-7 text-center shadow-hard sm:p-12">
          <span className="pointer-events-none absolute inset-4 rounded-[1.5rem] border-2 border-ink/15" />
          <CrescentMark accent="#FF5A36" />
          <p className="relative mt-5 text-sm font-black tracking-[.2em]">عِيدُك فرحة تتكرر</p>
          <h3 className="relative mt-3 font-display text-[clamp(2.5rem,8vw,4.5rem)] leading-tight">كل سنة وإنت بخير</h3>
          <p className="relative mt-4 max-w-xl whitespace-pre-wrap break-words text-balance text-lg font-semibold leading-9 text-ink-soft">
            {config.closing || "أتمنى أيامك الجاية تبقى مليانة ضحك ولمة وحاجات نفسك فيها. العيد بيحلى بوجودك."}
          </p>
          {extraUrl ? <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ink btn-lg relative mt-7">افتح المفاجأة الإضافية</a> : null}
          <button type="button" onClick={() => move(0)} className="btn btn-white btn-sm relative mt-7">
            <RotateCcw className="size-4" /> شوف الهدية تاني
          </button>
          <SceneControls step={step} onPick={move} />
        </section>
      ) : null}
    </div>
  );
}

const DEFAULT_MILESTONES: MemoryItem[] = [
  { id: "start", date: "أول خطوة", title: "حلم كبير", text: "بدأت الرحلة بإصرار، وكل يوم كنت بتقرب أكتر." },
  { id: "work", date: "مشوار طويل", title: "تعب يستاهل", text: "عدّيت الصعب واحدة واحدة، وما استسلمتش." },
  { id: "today", date: "النهارده", title: "وصلت", text: "دي لحظتك؛ افرح باللي حققته وخليك فخور بنفسك." },
];

export function GraduationGiftTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [step, setStep] = useState(0);
  const fx = useFx("confetti");
  const accent = config.themeAccent ?? "#FF5A36";
  const milestones = config.timeline?.length ? config.timeline.slice(0, 4) : DEFAULT_MILESTONES;

  function move(next: number) {
    setStep(next);
    fx.pop(next === 2 ? "confetti" : "stars");
    playSound(next === 2 ? "success" : "tap");
  }

  return (
    <div className="relative w-full">
      <Burst fire={fx.fire} effect={fx.effect} count={38} />
      {step === 0 ? (
        <section className="scene-enter relative flex min-h-[580px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-sky p-6 text-center shadow-hard sm:p-10">
          <span className="pointer-events-none absolute -end-10 -top-12 size-44 rounded-full border-2 border-ink/15 bg-white/35" />
          <span className="pointer-events-none absolute -start-8 bottom-4 size-32 rounded-full border-2 border-ink/15 bg-lilac/50" />
          <span className="chip relative bg-white">مشوارك يستاهل الاحتفال</span>
          <div className="relative mt-7 grid size-32 place-items-center rounded-[2rem] border-2 border-ink bg-paper shadow-hard-sm sm:size-36">
            <span className="text-7xl" aria-hidden="true">🎓</span>
            <span className="absolute -end-3 -top-3 grid size-11 place-items-center rounded-full border-2 border-ink bg-lime text-2xl">✦</span>
          </div>
          <p className="relative mt-7 font-display text-xl">لحظة فخر لـ</p>
          <h2 className="relative mt-2 max-w-full break-words font-display text-[clamp(2.7rem,9vw,5rem)] leading-tight">{recipient || "بطل الحكاية"}</h2>
          <p className="relative mt-3 max-w-md text-balance text-base font-semibold leading-8 text-ink-soft sm:text-lg">
            {config.subtitle || "كل خطوة وراها تعب، وكل إنجاز وراه حكاية تستاهل تتحكي."}
          </p>
          <button type="button" onClick={() => move(1)} className="btn btn-ink btn-lg relative mt-8">
            افتح رسالة الفخر <ArrowLeft className="size-5" />
          </button>
          <SceneControls step={step} onPick={move} />
        </section>
      ) : null}

      {step === 1 ? (
        <section className="scene-enter rounded-[2rem] border-2 border-ink bg-white p-5 shadow-hard sm:p-9">
          <div className="mx-auto max-w-2xl text-center">
            <span className="chip" style={{ backgroundColor: accent }}>رحلة تستحق أن تُروى</span>
            <h2 className="mt-4 font-display text-3xl leading-tight sm:text-4xl">{config.headline || "من أول خطوة للحظة الوصول"}</h2>
            <p className="mt-2 text-sm font-semibold text-ink-soft">كل محطة قرّبتك من النهارده.</p>
          </div>
          {config.photoUrl || config.gallery?.length ? (
            <Photo src={config.photoUrl || config.gallery?.[0]?.url} alt={config.gallery?.[0]?.caption ?? ""} emoji="🎓" className="mx-auto mt-6 aspect-[16/9] w-full max-w-2xl overflow-hidden rounded-2xl border-2 border-ink shadow-hard-sm" />
          ) : null}
          <div className="relative mx-auto mt-7 max-w-2xl space-y-3">
            <span className="absolute bottom-5 end-[1.35rem] top-5 w-1 rounded-full bg-lilac sm:end-[1.55rem]" />
            {milestones.map((item, index) => (
              <article key={item.id || index} className="relative flex gap-3 rounded-2xl border-2 border-ink bg-paper p-4 sm:gap-4">
                <span className="z-10 grid size-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-lime font-display">{String(index + 1).padStart(2, "0")}</span>
                <div className="min-w-0">
                  <p className="text-xs font-black text-muted">{item.date || `محطة ${index + 1}`}</p>
                  <h3 className="mt-1 font-display text-xl">{item.title || "محطة من الرحلة"}</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm font-semibold leading-7 text-ink-soft">{item.text || item.description || "كل خطوة ساهمت في الوصول للحظة دي."}</p>
                </div>
              </article>
            ))}
          </div>
          <p className="mx-auto mt-6 max-w-2xl whitespace-pre-wrap break-words text-center text-lg font-semibold leading-9 text-ink-soft">{message}</p>
          <p className="mt-3 text-center font-display text-xl">— {sender || "حد فخور بيك"}</p>
          <SceneControls step={step} onPick={move} />
        </section>
      ) : null}

      {step === 2 ? (
        <section className="scene-enter relative flex min-h-[520px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-ink p-7 text-center text-paper shadow-hard sm:p-12">
          <span className="pointer-events-none absolute inset-4 rounded-[1.5rem] border-2 border-paper/15" />
          <span className="relative grid size-24 place-items-center rounded-full border-2 border-ink bg-lime text-6xl shadow-hard-sm">🎓</span>
          <p className="relative mt-7 text-sm font-black tracking-[.2em] text-paper/70">اللي جاي أحلى</p>
          <h3 className="relative mt-2 font-display text-[clamp(2.6rem,8vw,4.6rem)] leading-tight" style={{ color: accent }}>مبروك يا {recipient || "بطل"}</h3>
          <p className="relative mt-4 max-w-xl whitespace-pre-wrap break-words text-balance text-lg font-semibold leading-9 text-paper/85">
            {config.closing || "النهارده مش نهاية الرحلة؛ دي بداية باب جديد. فخورين بيك وبكل اللي وصلت له."}
          </p>
          {extraUrl ? <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-lime btn-lg relative mt-7">افتح هديتك الإضافية</a> : null}
          <button type="button" onClick={() => move(0)} className="btn btn-white btn-sm relative mt-7">
            <RotateCcw className="size-4" /> شوف الرحلة تاني
          </button>
          <SceneControls step={step} onPick={move} />
        </section>
      ) : null}
    </div>
  );
}
