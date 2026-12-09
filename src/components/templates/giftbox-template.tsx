"use client";

import { useState } from "react";
import { Gift, RotateCcw, Sparkles } from "lucide-react";
import { Fx, Photo, Scene, useFx, type TplProps } from "./shared";
import { playSound } from "@/lib/sound";

export function GiftboxTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [phase, setPhase] = useState<0 | 1 | 2>(0); // closed · opening · reveal
  const [showExtra, setShowExtra] = useState(false);
  const fx = useFx("confetti");

  function open() {
    if (phase !== 0) return;
    setPhase(1);
    fx.pop("confetti");
    playSound("open");
    window.setTimeout(() => {
      setPhase(2);
      fx.pop("hearts");
      playSound("success");
    }, 1150);
  }

  return (
    <div className="w-full">
      <Fx fire={fx.fire} effect={fx.effect} count={60} />

      {phase < 2 ? (
        <Scene className="flex min-h-[560px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#C9B8FF] via-[#F6F1E7] to-[#FFD1BD] p-6 text-center shadow-hard sm:p-7">
          <p className="chip bg-white"><Gift className="size-4" /> افتح هديتك</p>
          <h2 className="mt-5 font-display text-[clamp(2.4rem,8vw,4.2rem)] leading-[1.04]">
            {phase === 0 ? `هدية مستنياك يا ${recipient || "غالي"}` : "الصندوق بيفتح..."}
          </h2>

          <button type="button" onClick={open} aria-label="افتح الصندوق" className="relative mt-10 block max-w-full">
            <div className="relative h-52 w-56 sm:h-64 sm:w-72">
              {/* box base */}
              <div className="absolute inset-x-0 bottom-0 top-24 rounded-[1.4rem] border-4 border-ink bg-flame shadow-hard" />
              <div className="absolute bottom-0 left-1/2 top-24 w-[18%] -translate-x-1/2 border-x-4 border-ink bg-lime" />
              {/* lid */}
              <div
                className="absolute inset-x-[-6%] top-16 z-20 h-16 rounded-[1.2rem] border-4 border-ink bg-[#FF7A52] shadow-hard-sm transition-all duration-[1100ms] ease-[cubic-bezier(.2,.9,.3,1.3)]"
                style={phase === 1 ? { transform: "translateY(-70px) rotate(-14deg)", opacity: 0.95 } : undefined}
              >
                <div className="absolute inset-y-0 left-1/2 w-[16%] -translate-x-1/2 border-x-4 border-ink bg-lime" />
                <span className="absolute -top-9 left-1/2 -translate-x-1/2 text-5xl">🎀</span>
              </div>
              {/* glow from inside */}
              <div className={`absolute inset-x-6 top-24 z-10 h-10 rounded-full bg-lime blur-md transition-opacity duration-700 ${phase === 1 ? "opacity-100" : "opacity-0"}`} />
            </div>
          </button>

          {phase === 0 ? (
            <button type="button" onClick={open} className="btn btn-ink btn-lg mt-10">
              <Sparkles className="size-5" /> افتح الهدية
            </button>
          ) : (
            <p className="mt-10 font-bold text-ink-soft">لحظة... المفاجأة طالعة 🎉</p>
          )}
          <p className="mt-4 text-sm font-bold text-muted">من {sender || "حد بيحبك"}</p>
        </Scene>
      ) : (
        <Scene className="rounded-[2rem] border-2 border-ink bg-white p-6 text-center shadow-hard sm:p-9">
          <span className="chip bg-lime">🎉 المفاجأة وصلت</span>

          <div className="mx-auto mt-6 max-w-md">
            <Photo
              src={config.photoUrl}
              alt="صورة الهدية"
              emoji="🎁"
              className="aspect-[4/3] w-full rounded-[1.8rem] border-4 border-ink shadow-hard"
            />
          </div>

          <h3 className="mt-7 font-display text-[clamp(2.2rem,7vw,3.6rem)] leading-tight">إلى {recipient || "أغلى الناس"}</h3>
          <p className="mx-auto mt-4 max-w-md whitespace-pre-wrap break-words text-xl leading-10 text-ink-soft">{message || "أتمنى تعجبك الهدية دي! عملتها بحب كبير ليك."}</p>

          {config.extraSurprise ? (
            <div className="mx-auto mt-6 max-w-md">
              {!showExtra ? (
                <button type="button" onClick={() => { setShowExtra(true); fx.pop("hearts"); playSound("pop"); }} className="btn btn-lilac btn-lg">
                  <Sparkles className="size-5" /> في مفاجأة إضافية.. افتحها
                </button>
              ) : (
                <p className="scene-enter rounded-2xl border-2 border-dashed border-ink bg-lime/40 p-5 text-lg font-bold leading-9">{config.extraSurprise}</p>
              )}
            </div>
          ) : null}

          {extraUrl ? (
            <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-flame btn-lg mt-7">🎁 افتح الرابط الخاص بالمفاجأة</a>
          ) : null}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={() => { setPhase(0); setShowExtra(false); }} className="btn btn-white btn-sm">
              <RotateCcw className="size-4" /> افتحها تاني
            </button>
            <span className="font-display text-2xl text-ink">فرحة ديجيتال</span>
          </div>
        </Scene>
      )}
    </div>
  );
}
