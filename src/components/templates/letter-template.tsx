"use client";

import { useEffect, useState } from "react";
import { Heart, MailOpen, RotateCcw } from "lucide-react";
import { Fx, Photo, Scene, TplNav, useFx, type TplProps } from "./shared";
import { playSound } from "@/lib/sound";

export function LetterTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [step, setStep] = useState(0);
  const [opening, setOpening] = useState(false);
  const paragraphs = (message || "رسالة إليك من القلب").split(/\n+/).filter(Boolean);
  const [typing, setTyping] = useState({ key: "", count: 0 });
  const fx = useFx("hearts");

  // The number of revealed paragraphs is derived; only the counter lives in state.
  const typeKey = step === 1 ? `open-${paragraphs.length}` : "idle";
  if (typing.key !== typeKey) setTyping({ key: typeKey, count: 0 });
  const shown = typing.count;

  useEffect(() => {
    if (step !== 1) return;
    const id = window.setInterval(() => {
      setTyping((prev) => (prev.key !== typeKey || prev.count >= paragraphs.length ? prev : { ...prev, count: prev.count + 1 }));
    }, 850);
    return () => window.clearInterval(id);
  }, [step, typeKey, paragraphs.length]);

  function openEnvelope() {
    if (opening) return;
    setOpening(true);
    fx.pop("hearts");
    playSound("open");
    window.setTimeout(() => setStep(1), 900);
  }

  return (
    <div className="w-full">
      <Fx fire={fx.fire} effect={fx.effect} count={40} />

      {step === 0 ? (
        <Scene className="flex min-h-[560px] flex-col items-center justify-center rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#F1E6FF] via-[#FFE3EE] to-[#FFF3D4] p-7 shadow-hard">
          <p className="chip bg-white"><MailOpen className="size-4" /> رسالة إليك</p>

          <button type="button" onClick={openEnvelope} aria-label="افتح الظرف" className="group relative mt-10 block w-full max-w-sm">
            <div className="relative aspect-[4/3] w-full">
              {/* envelope body */}
              <div className="absolute inset-x-0 bottom-0 top-10 rounded-[1.6rem] border-4 border-ink bg-white shadow-hard" />
              {/* letter peeking */}
              <div
                className="absolute inset-x-6 bottom-6 top-2 rounded-2xl border-2 border-ink/70 bg-[#FFFDF7] p-5 text-end transition-all duration-700"
                style={{ transform: opening ? "translateY(-46%)" : "translateY(6%)", opacity: opening ? 1 : 0.9 }}
              >
                <p className="font-display text-2xl text-flame">{config.letterTitle || "رسالة إليك"}</p>
                <div className="mt-3 space-y-2">
                  <span className="block h-2.5 w-11/12 rounded-full bg-ink/15" />
                  <span className="block h-2.5 w-full rounded-full bg-ink/10" />
                  <span className="block h-2.5 w-4/5 rounded-full bg-ink/10" />
                </div>
              </div>
              {/* pocket + flap */}
              <div className="absolute inset-x-0 bottom-0 top-24 rounded-b-[1.6rem] border-4 border-t-0 border-ink bg-[#FFE9F1]" style={{ clipPath: "polygon(0 22%, 50% 78%, 100% 22%, 100% 100%, 0 100%)" }} />
              <div
                className="absolute inset-x-0 top-10 h-28 origin-top rounded-t-[1.6rem] border-4 border-ink bg-[#FFD1E3] transition-transform duration-700"
                style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)", transform: opening ? "rotateX(180deg)" : "rotateX(0deg)", zIndex: opening ? 0 : 30, borderBottom: "none" }}
              />
              {/* wax seal */}
              <span
                className={`absolute left-1/2 top-[58%] z-40 grid size-20 -translate-x-1/2 place-items-center rounded-full border-4 border-ink bg-[#D6336C] text-4xl text-white shadow-hard-sm transition-all duration-500 ${opening ? "scale-0 opacity-0" : "heart-beat"}`}
              >
                <Heart className="size-9 fill-white" />
              </span>
            </div>
          </button>

          <h2 className="mt-9 text-center font-display text-[clamp(2.2rem,7vw,3.6rem)] leading-tight">إلى {recipient || "أغلى الناس"}</h2>
          <p className="mt-2 text-sm font-bold text-ink-soft">من {sender || "حد بيحبك"} · دوس على الظرف</p>
        </Scene>
      ) : null}

      {step === 1 ? (
        <Scene className="rounded-[2rem] border-2 border-ink bg-[#FFFDF7] p-7 shadow-hard sm:p-10">
          <div className="mx-auto max-w-md">
            <p className="text-center font-display text-4xl text-[#D6336C]">{config.letterTitle || "رسالة إليك"}</p>
            <p className="mt-2 text-center text-sm font-bold text-muted">إلى {recipient || "صديقي العزيز"}</p>
            <div className="my-6 h-[3px] rounded-full bg-ink" />

            <div className="min-h-[180px] space-y-4">
              {paragraphs.slice(0, Math.max(1, shown)).map((p, i) => (
                <p key={i} className="scene-enter whitespace-pre-wrap break-words text-center text-xl leading-[2.1] text-ink">
                  {p}
                </p>
              ))}
              {shown < paragraphs.length ? (
                <button type="button" onClick={() => setTyping({ key: typeKey, count: paragraphs.length })} className="mx-auto block text-sm font-bold text-flame underline underline-offset-4">
                  أظهر الرسالة كاملة
                </button>
              ) : null}
            </div>

            {config.photoUrl ? (
              <Photo src={config.photoUrl} alt="صورة من المرسل" emoji="💌" className="mx-auto mt-6 aspect-[4/3] w-full max-w-sm rounded-[1.4rem] border-2 border-ink shadow-hard-sm" />
            ) : null}

            <p className="mt-8 text-end font-display text-3xl">{config.signature || sender || "محبك"}</p>

            <TplNav onBack={() => setStep(0)} onNext={() => { setStep(2); fx.pop("hearts"); }} nextLabel="خاتمة القلب" nextTone="btn-lilac" />
          </div>
        </Scene>
      ) : null}

      {step === 2 ? (
        <Scene className="flex min-h-[560px] flex-col items-center justify-center rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#3B1230] to-[#7A1E4B] p-7 text-center text-paper shadow-hard">
          <span className="heart-beat grid size-28 place-items-center rounded-full border-4 border-paper/80 bg-[#D6336C] text-6xl shadow-hard">💖</span>
          <h3 className="mt-8 font-display text-[clamp(2.4rem,8vw,4.2rem)] leading-tight">
            {sender ? `من ${sender} ` : ""}بيحبك جداً
          </h3>
          <p className="mt-3 max-w-sm text-lg leading-9 text-paper/85">{message ? "الرسالة دي معمولة بحب خاص ليك." : "فرحة ديجيتال — رسائل بتوصل من القلب للقلب."}</p>
          {extraUrl ? <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-flame btn-lg mt-7">🎁 وفي مفاجأة مستنياك</a> : null}
          <button type="button" onClick={() => setStep(0)} className="btn btn-white btn-sm mt-7">
            <RotateCcw className="size-4" /> اقرأها تاني
          </button>
        </Scene>
      ) : null}
    </div>
  );
}
