"use client";

import { useEffect, useState } from "react";
import { Cake, PartyPopper, RotateCcw } from "lucide-react";
import { Fx, Photo, Scene, SceneDots, TplNav, useFx, type TplProps } from "./shared";
import { playSound } from "@/lib/sound";

const SLIDES = [
  { emoji: "🎂", bg: "linear-gradient(150deg,#FFD1E3,#FFE9A8)", title: "عيد ميلاد سعيد" },
  { emoji: "🎈", bg: "linear-gradient(150deg,#FFE9A8,#D9FF4F)", title: "أمنيات حلوة" },
  { emoji: "🎁", bg: "linear-gradient(150deg,#D9FF4F,#C9B8FF)", title: "ومفاجأة كمان" },
];

function CakeArt({ blown }: { blown: boolean }) {
  const candles = [78, 120, 162];
  return (
    <svg viewBox="0 0 240 200" className="mx-auto w-56 sm:w-64" role="img" aria-label="كعكة عيد الميلاد">
      <ellipse cx="120" cy="182" rx="98" ry="13" fill="#fff" stroke="#151311" strokeWidth="4" />
      <rect x="42" y="118" width="156" height="62" rx="16" fill="#FF8FB3" stroke="#151311" strokeWidth="4" />
      <path d="M42 134 q13 16 26 0 t26 0 t26 0 t26 0 t26 0 t26 0 v-16 h-156 Z" fill="#FFF3F7" stroke="#151311" strokeWidth="3" />
      <rect x="66" y="82" width="108" height="44" rx="14" fill="#FFD45E" stroke="#151311" strokeWidth="4" />
      <path d="M66 96 q11 14 22 0 t22 0 t22 0 t22 0 t20 0 v-14 h-108 Z" fill="#FFF7D6" stroke="#151311" strokeWidth="3" />
      {candles.map((x, i) => (
        <g key={i}>
          <rect x={x - 4} y="44" width="8" height="40" rx="3" fill={i % 2 ? "#C9B8FF" : "#7FD1FF"} stroke="#151311" strokeWidth="2.5" />
          <line x1={x} y1="44" x2={x} y2="36" stroke="#151311" strokeWidth="2.5" strokeLinecap="round" />
          {!blown ? (
            <g className="candle-flame" style={{ transformBox: "fill-box", transformOrigin: "center bottom" }}>
              <ellipse cx={x} cy="29" rx="6" ry="9" fill="#FFB02E" stroke="#151311" strokeWidth="2" />
              <ellipse cx={x} cy="31" rx="2.6" ry="4" fill="#FFF3B0" />
            </g>
          ) : (
            <circle className="candle-smoke" cx={x} cy="28" r="5" fill="#9A948A" opacity="0.5" />
          )}
        </g>
      ))}
    </svg>
  );
}

export function BirthdayTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [step, setStep] = useState(0);
  const [slide, setSlide] = useState(0);
  const [blown, setBlown] = useState(false);
  const fx = useFx("confetti");
  const photos = config.photos ?? [];
  const gallery = photos.length ? photos : SLIDES.map((s, i) => ({ id: `s${i}`, url: "", caption: s.title, emoji: s.emoji, bg: s.bg }));
  const g = gallery[slide % gallery.length];

  useEffect(() => {
    if (step !== 1 || photos.length > 1) return;
    const id = window.setInterval(() => setSlide((s) => (s + 1) % gallery.length), 2600);
    return () => window.clearInterval(id);
  }, [step, photos.length, gallery.length]);

  return (
    <div className="w-full">
      <Fx fire={fx.fire} effect={fx.effect} count={step === 3 ? 56 : 30} />

      {step === 0 ? (
        <Scene className="flex min-h-[560px] flex-col items-center justify-center rounded-[2rem] border-2 border-ink p-7 text-center shadow-hard" >
          <div className="floaty grid size-32 place-items-center rounded-[2.2rem] border-4 border-ink bg-white text-8xl shadow-hard" style={{ ["--r" as string]: "-6deg" }}>
            🎂
          </div>
          <p className="chip mt-7 bg-white"><PartyPopper className="size-4" /> مفاجأة عيد ميلاد</p>
          <h2 className="mt-5 font-display text-[clamp(2.6rem,8vw,4.6rem)] leading-[1.02]">{recipient || "يا بطل"}</h2>
          <p className="mt-3 max-w-sm text-lg font-bold leading-8 text-ink-soft">من {sender || "حد بيحبك"} — جهّزنا لك تجربة صغيرة فيها ذكريات وفرحة ومفاجأة.</p>
          <button
            type="button"
            onClick={() => { setStep(1); fx.pop("confetti"); playSound("open"); }}
            className="btn btn-flame btn-lg mt-8"
          >
            يلا نبدأ <span className="text-xl">🎉</span>
          </button>
          <div className="mt-8"><SceneDots count={4} index={step} onPick={setStep} /></div>
        </Scene>
      ) : null}

      {step === 1 ? (
        <Scene className="rounded-[2rem] border-2 border-ink bg-white p-5 shadow-hard sm:p-7">
          <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-[1.6rem] border-2 border-ink">
            {g.url ? (
              <Photo src={g.url} alt={g.caption ?? ""} className="h-full w-full" imgClassName="kenburns" />
            ) : (
              <div className="grid h-full w-full place-items-center" style={{ background: (g as { bg?: string }).bg ?? "linear-gradient(150deg,#FFD1E3,#FFE9A8)" }}>
                <span className="floaty text-[7rem]" style={{ ["--r" as string]: "0deg" }}>{(g as { emoji?: string }).emoji ?? "🎁"}</span>
              </div>
            )}
            <span className="chip absolute bottom-3 start-3 bg-white/95">{g.caption || "لحظة حلوة"}</span>
          </div>

          <div className="mt-4 flex items-center justify-center gap-3">
            <button type="button" aria-label="السابق" onClick={() => setSlide((s) => (s - 1 + gallery.length) % gallery.length)} className="grid size-10 place-items-center rounded-full border-2 border-ink bg-paper font-bold transition hover:bg-lime">‹</button>
            <SceneDots count={gallery.length} index={slide % gallery.length} onPick={setSlide} />
            <button type="button" aria-label="التالي" onClick={() => setSlide((s) => (s + 1) % gallery.length)} className="grid size-10 place-items-center rounded-full border-2 border-ink bg-paper font-bold transition hover:bg-lime">›</button>
          </div>

          <h3 className="mt-5 text-center font-display text-3xl">معرض الفرحة</h3>
          <p className="mt-2 text-center text-sm font-bold text-muted">{photos.length ? `${photos.length} صور من قلب الحدث` : "أضف صورك من الاستوديو لتظهر هنا"}</p>

          <TplNav onBack={() => setStep(0)} onNext={() => setStep(2)} nextLabel="التهنئة" />
          <div className="mt-4"><SceneDots count={4} index={step} onPick={setStep} /></div>
        </Scene>
      ) : null}

      {step === 2 ? (
        <Scene className="rounded-[2rem] border-2 border-ink bg-[#FFF6FB] p-7 text-center shadow-hard">
          <span className="chip bg-white">تهنئة شخصية</span>
          <h3 className="mt-5 font-display text-[clamp(2.2rem,7vw,3.6rem)] leading-tight">كل سنة وإنت طيب يا {recipient || "غالي"}! 🎉</h3>
          {config.age ? <span className="chip mt-4 bg-lime">🎂 {config.age} سنة حلوة</span> : null}
          <p className="mx-auto mt-6 max-w-md whitespace-pre-wrap break-words text-xl leading-10 text-ink-soft">{config.greeting || message || "عيد ميلاد سعيد! أتمنى لك سنة مليانة فرح وصحة ونجاح."}</p>
          <TplNav onBack={() => setStep(1)} onNext={() => { setStep(3); fx.pop("confetti"); }} nextLabel="المفاجأة الأخيرة" />
          <div className="mt-4"><SceneDots count={4} index={step} onPick={setStep} /></div>
        </Scene>
      ) : null}

      {step === 3 ? (
        <Scene className="flex min-h-[560px] flex-col items-center justify-center rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#2A1730] to-[#5B2A4E] p-7 text-center text-paper shadow-hard">
          <CakeArt blown={blown} />
          {!blown ? (
            <button
              type="button"
              onClick={() => { setBlown(true); fx.pop("confetti"); playSound("success"); }}
              className="btn btn-lime btn-lg mt-4"
            >
              <Cake className="size-5" /> اطفِ الشموع
            </button>
          ) : (
            <div className="scene-enter mt-4">
              <p className="font-display text-4xl text-lime">أمنيتك اتحققت! ✨</p>
              <p className="mx-auto mt-3 max-w-sm text-lg leading-9 text-paper/85">{config.finalSurprise || "كل أمنياتك الحلوة في الطريق ليك السنة دي."}</p>
              {extraUrl ? (
                <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-flame btn-lg mt-6">🎁 افتح المفاجأة الإضافية</a>
              ) : null}
              <button type="button" onClick={() => { setStep(0); setBlown(false); setSlide(0); }} className="btn btn-white btn-sm mt-6">
                <RotateCcw className="size-4" /> شوفها تاني
              </button>
            </div>
          )}
          <div className="mt-8"><SceneDots count={4} index={step} onPick={setStep} /></div>
        </Scene>
      ) : null}
    </div>
  );
}
