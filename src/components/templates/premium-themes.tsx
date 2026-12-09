"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { Burst } from "@/components/motion";
import { Photo, SceneDots, useFx, type TplProps } from "./shared";
import { playSound } from "@/lib/sound";

/* ------------------------------------------------------------------ */
/* Shared small primitives                                             */
/* ------------------------------------------------------------------ */

function useSceneFx(initial: "confetti" | "hearts" | "stars" = "stars") {
  return useFx(initial);
}

function StageNav({
  step,
  count = 3,
  onPick,
  onBack,
  onNext,
  nextLabel,
  dark = false,
}: {
  step: number;
  count?: number;
  onPick?: (i: number) => void;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  dark?: boolean;
}) {
  return (
    <div className={`mt-7 flex items-center justify-between gap-3 ${dark ? "text-white" : ""}`}>
      {step > 0 && onBack ? (
        <button type="button" onClick={onBack} className={`btn btn-sm ${dark ? "btn-white" : "btn-white"}`}>
          السابق
        </button>
      ) : (
        <span className="w-[4.5rem]" />
      )}
      {onPick ? <SceneDots count={count ?? 3} index={step} onPick={onPick} /> : <span className="w-10" />}
      {onNext && nextLabel ? (
        <button type="button" onClick={onNext} className={`btn btn-sm ${dark ? "btn-lime" : "btn-flame"}`}>
          {nextLabel}
        </button>
      ) : (
        <span className="w-[4.5rem]" />
      )}
    </div>
  );
}

function GalleryOrFallback({
  photos,
  fallback = ["👑", "✨", "🥂"],
  dark = false,
}: {
  photos?: { id: string; url: string; caption?: string }[];
  fallback?: string[];
  dark?: boolean;
}) {
  const list = photos ?? [];
  if (list.length > 0) {
    return (
      <div className="grid grid-cols-2 gap-3">
        {list.slice(0, 5).map((photo, i) => (
          <Photo
            key={photo.id || i}
            src={photo.url}
            alt={photo.caption ?? ""}
            emoji={fallback[i % fallback.length]}
            className={`overflow-hidden rounded-2xl border-2 border-ink shadow-hard-sm ${i === 0 ? "col-span-2 aspect-[16/9]" : "aspect-square"}`}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      {fallback.map((emoji, i) => (
        <Photo
          key={i}
          emoji={emoji}
          className={`overflow-hidden rounded-2xl border-2 border-ink shadow-hard-sm ${i === 0 ? "col-span-2 aspect-[16/9]" : "aspect-square"} ${dark ? "bg-white/10" : ""}`}
        />
      ))}
    </div>
  );
}

function ReplayButton({ onReplay, dark = false }: { onReplay: () => void; dark?: boolean }) {
  return (
    <button type="button" onClick={onReplay} className={`btn btn-sm mt-8 ${dark ? "btn-white" : "btn-white"}`}>
      <RotateCcw className="size-4" /> عرض التجربة تاني
    </button>
  );
}

function SnowLikeStars() {
  const stars = useMemo(() => Array.from({ length: 18 }, (_, i) => ({
    left: (i * 53 + 8) % 100,
    top: (i * 37 + 12) % 90,
    delay: (i % 6) * 0.4,
    size: 3 + (i % 4),
  })), []);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {stars.map((s, i) => (
        <span key={i} className="xmas-twinkle absolute rounded-full bg-[#F6E7B8]" style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s` }} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Royal Elegance                                                    */
/* ------------------------------------------------------------------ */

export function RoyalEleganceTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [step, setStep] = useState(0);
  const fx = useSceneFx("stars");
  const photos = config.gallery ?? config.photos;

  return (
    <div className="relative w-full">
      <Burst fire={fx.fire} effect={fx.effect} count={42} />

      {step === 0 ? (
        <div className="relative flex min-h-[620px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-[radial-gradient(circle_at_50%_12%,#4A3814_0%,#21180A_52%,#0E0B06_100%)] p-6 text-center text-[#F7EAC4] shadow-hard sm:p-10">
          <div className="pointer-events-none absolute inset-4 rounded-[1.6rem] border border-[#C9A24B]/45" />
          <div className="pointer-events-none absolute left-5 top-5 size-10 rounded-tl-3xl border-l-2 border-t-2 border-[#E7CE85]/70" />
          <div className="pointer-events-none absolute right-5 top-5 size-10 rounded-tr-3xl border-r-2 border-t-2 border-[#E7CE85]/70" />
          <div className="pointer-events-none absolute bottom-5 left-5 size-10 rounded-bl-3xl border-b-2 border-l-2 border-[#E7CE85]/70" />
          <div className="pointer-events-none absolute bottom-5 right-5 size-10 rounded-br-3xl border-b-2 border-r-2 border-[#E7CE85]/70" />

          <span className="xmas-glow relative grid size-28 place-items-center rounded-full border-2 border-[#E7CE85] bg-[#C9A24B]/15 text-7xl shadow-[0_0_50px_rgba(201,162,75,.35)]">👑</span>
          <p className="chip relative mt-7 border-[#E7CE85]/60 bg-transparent text-[#F1DDA6]">ROYAL INVITATION</p>
          <h2 className="xmas-name relative mt-5 max-w-full text-balance font-display text-[clamp(3rem,10vw,5.4rem)] leading-[1.02] text-[#F6E7B8]">
            {recipient || "ضيفنا الكريم"}
          </h2>
          <div className="relative mt-5 flex items-center gap-3 text-[#D8BD76]">
            <span className="h-px w-14 bg-[#C9A24B]/70" />
            <Sparkles className="size-5" />
            <span className="h-px w-14 bg-[#C9A24B]/70" />
          </div>
          <p className="relative mt-4 max-w-md text-balance text-base font-bold leading-8 text-[#F3E7C6]/85 sm:text-lg">
            دعوة ملكية خاصة إلى أمسية استثنائية من الأناقة والفرح — مقدمة من {sender || "عائلتك"}.
          </p>
          <button type="button" onClick={() => { setStep(1); fx.pop("stars"); playSound("open"); }} className="btn btn-lg relative mt-9 border-[#151311] bg-gradient-to-b from-[#F0D488] to-[#C9A24B] text-ink shadow-hard">
            افتح الدعوة الملكية 👑
          </button>
          <div className="relative mt-7"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="scene-enter relative overflow-hidden rounded-[2rem] border-2 border-ink bg-[#FBF6E9] p-6 shadow-hard sm:p-10">
          <div className="pointer-events-none absolute inset-3 rounded-[1.5rem] border-2 border-[#C9A24B]/45" />
          <div className="relative text-center">
            <p className="font-display text-3xl text-[#8A6A1F]">{config.headline || "دعوة ملكية خاصة"}</p>
            <p className="mt-1 text-sm font-bold text-[#8A6A1F]/70">{config.subtitle || "بكل فخر واعتزاز"}</p>
          </div>

          <div className="relative mx-auto mt-7 max-w-xl">
            <GalleryOrFallback photos={photos} fallback={["👑", "🥂", "✨"]} />
          </div>

          <p className="relative mx-auto mt-7 max-w-xl whitespace-pre-wrap break-words text-balance text-center text-xl font-semibold leading-[2] text-[#3A2E16]">
            {message || "يشرفنا حضوركم في أمسيتنا الملكية الخاصة، حيث الأناقة والفرح ولحظات لا تُنسى."}
          </p>

          <div className="relative mt-8 flex items-center justify-center gap-3">
            <span className="h-px w-16 bg-[#C9A24B]" />
            <span className="font-display text-2xl text-[#8A6A1F]">{sender || "صاحب الدعوة"}</span>
            <span className="h-px w-16 bg-[#C9A24B]" />
          </div>

          <StageNav step={step} onBack={() => setStep(0)} onNext={() => { setStep(2); fx.pop("stars"); }} nextLabel="الختام الملكي ✨" />
        </div>
      ) : null}

      {step === 2 ? (
        <div className="relative flex min-h-[560px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-[radial-gradient(circle_at_50%_20%,#3A2C12_0%,#15100A_60%,#0A0805_100%)] p-8 text-center text-[#F7EAC4] shadow-hard">
          <SnowLikeStars />
          <span className="relative text-7xl xmas-glow">👑</span>
          <h3 className="xmas-name relative mt-6 font-display text-[clamp(2.4rem,8vw,4.2rem)] leading-tight text-[#F0D488]">ختام ملكي</h3>
          <p className="relative mx-auto mt-5 max-w-lg whitespace-pre-wrap break-words text-balance text-xl font-bold leading-10 text-[#F3E7C6]/90">
            {config.closing || "كل سنة وأنتم الملوك والملكات في قلوبنا — شكرًا لحضوركم."}
          </p>
          {extraUrl ? (
            <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-lime btn-lg relative mt-8">🎁 هدية إضافية</a>
          ) : null}
          <ReplayButton dark onReplay={() => setStep(0)} />
          <div className="relative mt-6"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Soft Memories                                                     */
/* ------------------------------------------------------------------ */

export function SoftMemoriesTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [step, setStep] = useState(0);
  const fx = useSceneFx("hearts");
  const photos = config.gallery ?? config.photos;
  const timeline = config.timeline && config.timeline.length > 0 ? config.timeline : [
    { id: "s1", date: "اللقاء الأول", title: "أول ذكرى", text: "يوم اتجمعنا لأول مرة وضحكنا من قلبنا." },
    { id: "s2", date: "أحلى لحظة", title: "ذكرى كبيرة", text: "لحظة مستحيل تتنسي بينا." },
    { id: "s3", date: "اليوم", title: "فرحة جديدة", text: "والحكاية لسه بتكمل." },
  ];

  return (
    <div className="relative w-full">
      <Burst fire={fx.fire} effect={fx.effect} count={38} />

      {step === 0 ? (
        <div className="relative flex min-h-[620px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#FFE9F0] via-[#FBEAD9] to-white p-6 text-center shadow-hard sm:p-10">
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            {["🌸", "✿", "🌷", "🤍", "🌸", "✿"].map((f, i) => (
              <span key={i} className="floaty absolute text-3xl opacity-70" style={{ left: `${8 + i * 16}%`, top: `${12 + ((i * 29) % 62)}%`, animationDelay: `${i * 0.7}s`, ["--r" as string]: `${i % 2 ? 12 : -12}deg` } as React.CSSProperties}>{f}</span>
            ))}
          </div>

          <div className="relative">
            <Photo src={config.photoUrl || photos?.[0]?.url} emoji="🌸" className="mx-auto aspect-square w-56 overflow-hidden rounded-[2.4rem] border-4 border-white bg-white shadow-hard sm:w-64" />
            <span className="absolute -bottom-4 -end-4 grid size-16 rotate-12 place-items-center rounded-2xl border-2 border-ink bg-[#F4A6C0] text-4xl shadow-hard-sm">💌</span>
          </div>

          <p className="chip relative mt-9 bg-white/90">Soft Memories</p>
          <h2 className="xmas-name relative mt-4 max-w-full text-balance font-display text-[clamp(2.8rem,9vw,5rem)] leading-[1.03] text-[#B3265B]">
            {recipient || "يا أغلى الناس"}
          </h2>
          <p className="relative mt-3 max-w-md text-balance text-base font-bold leading-8 text-[#8A4A63]">ذكرياتنا الجميلة محفوظة هنا — من {sender || "قلب يحبك"}.</p>
          <button type="button" onClick={() => { setStep(1); fx.pop("hearts"); playSound("pop"); }} className="btn btn-lg relative mt-8 bg-[#D6336C] text-white">
            افتح ذكرياتنا 🌸
          </button>
          <div className="relative mt-7"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="scene-enter rounded-[2rem] border-2 border-ink bg-[#FFF9FB] p-6 shadow-hard sm:p-9">
          <h3 className="text-center font-display text-4xl text-[#D6336C]">تايم لاين الذكريات</h3>
          <div className="relative mx-auto mt-8 max-w-xl">
            <span className="absolute bottom-2 start-[19px] top-2 w-1 rounded-full bg-[#F4A6C0]" aria-hidden />
            <div className="space-y-6">
              {timeline.slice(0, 6).map((item, i) => (
                <div key={item.id || i} className="relative flex items-start gap-4">
                  <span className="relative z-10 grid size-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-white text-xl shadow-hard-sm">{["🌷", "📸", "💖", "✨", "🌸", "🤍"][i % 6]}</span>
                  <div className="min-w-0 flex-1 rounded-2xl border-2 border-ink/80 bg-white p-4 shadow-hard-sm">
                    <p className="text-xs font-black text-[#D6336C]">{item.date}</p>
                    <p className="mt-1 font-display text-2xl leading-tight">{item.title}</p>
                    {item.text || item.description ? <p className="mt-1 break-words text-sm font-semibold leading-7 text-ink-soft">{item.text || item.description}</p> : null}
                    {item.photo ? <Photo src={item.photo} emoji="📷" className="mt-3 aspect-[16/9] w-full overflow-hidden rounded-xl border-2 border-ink/70" /> : null}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mx-auto mt-7 max-w-xl">
            <GalleryOrFallback photos={photos?.slice(1)} fallback={["🌷", "📸", "💞"]} />
          </div>

          <StageNav step={step} onBack={() => setStep(0)} onNext={() => { setStep(2); fx.pop("hearts"); }} nextLabel="الرسالة الختامية 💗" />
        </div>
      ) : null}

      {step === 2 ? (
        <div className="relative flex min-h-[560px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#5B1738] via-[#8E2A55] to-[#D6336C] p-8 text-center text-white shadow-hard">
          <span className="heart-beat relative text-8xl">💞</span>
          <h3 className="xmas-name relative mt-6 font-display text-[clamp(2.4rem,8vw,4.2rem)] leading-tight">رسالة من القلب</h3>
          <p className="relative mx-auto mt-5 max-w-lg whitespace-pre-wrap break-words text-balance text-xl font-bold leading-10 text-white/95">
            {message || config.closing || "كل ذكرى معاك أغلى من ألف هدية — بحبك."}
          </p>
          <p className="relative mt-6 font-display text-3xl text-[#FFE3EE]">{sender || "محبك"}</p>
          {extraUrl ? <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-white btn-lg relative mt-8">🎁 هدية إضافية</a> : null}
          <ReplayButton dark onReplay={() => setStep(0)} />
          <div className="relative mt-6"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Modern Editorial                                                 */
/* ------------------------------------------------------------------ */

export function ModernEditorialTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [step, setStep] = useState(0);
  const fx = useSceneFx("confetti");
  const accent = config.themeAccent || "#FF5A36";
  const photos = config.gallery ?? config.photos;

  return (
    <div className="relative w-full">
      <Burst fire={fx.fire} effect={fx.effect} count={34} />

      {step === 0 ? (
        <div className="scene-enter relative overflow-hidden rounded-[2px] border-2 border-ink bg-[#F7F6F2] p-6 shadow-hard sm:p-10">
          <div className="flex items-center justify-between border-b-2 border-ink pb-3 text-[11px] font-black tracking-[.25em]">
            <span>ISSUE 01</span>
            <span>FARHA DIGITAL</span>
            <span>2026</span>
          </div>

          <div className="mt-8 grid grid-cols-12 items-end gap-4">
            <h2 className="col-span-12 min-w-0 text-balance font-display text-[clamp(3.4rem,15vw,8.5rem)] leading-[.86] tracking-tight text-ink sm:col-span-8">
              {recipient || "YOU"}
            </h2>
            <div className="col-span-12 sm:col-span-4">
              <Photo src={config.photoUrl || photos?.[0]?.url} emoji="📰" className="aspect-[3/4] w-full overflow-hidden rounded-[2px] border-2 border-ink shadow-hard-sm" />
            </div>
          </div>

          <p className="mt-6 max-w-xl text-balance text-2xl font-black leading-[1.25] sm:text-4xl">
            قصة <span className="px-2 text-white" style={{ background: accent }}>{sender || "فرحة"}</span> في عدد خاص عن الفرح.
          </p>
          <p className="mt-4 max-w-lg text-base font-semibold leading-8 text-ink-soft">تجربة تحريرية حديثة — عناوين ضخمة، صور بأحجام مختلفة، ومساحات بيضاء مدروسة.</p>

          <button type="button" onClick={() => { setStep(1); fx.pop("confetti"); playSound("pop"); }} className="btn btn-ink btn-lg mt-9 rounded-[2px]">
            افتح العدد الخاص →
          </button>
          <div className="mt-7"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="scene-enter rounded-[2px] border-2 border-ink bg-white p-5 shadow-hard sm:p-9">
          <div className="grid grid-cols-12 gap-4 sm:gap-6">
            <div className="col-span-12 sm:col-span-7">
              <Photo src={photos?.[0]?.url} emoji="🎬" className="aspect-[16/11] w-full overflow-hidden rounded-[2px] border-2 border-ink" />
            </div>
            <div className="col-span-12 flex flex-col justify-center sm:col-span-5">
              <span className="text-xs font-black tracking-[.3em]" style={{ color: accent }}>FEATURE / 01</span>
              <p className="mt-3 whitespace-pre-wrap break-words text-balance text-2xl font-black leading-[1.35] sm:text-[1.7rem]">
                {message || "في هذا العدد: لحظات لا تُنسى، صور من القلب، ودعوة إلى الفرح."}
              </p>
            </div>
            <div className="col-span-6 sm:col-span-4">
              <Photo src={photos?.[1]?.url} emoji="📸" className="aspect-square w-full overflow-hidden rounded-[2px] border-2 border-ink" />
            </div>
            <div className="col-span-6 flex items-end sm:col-span-8">
              <blockquote className="border-s-4 p-4 text-lg font-bold leading-8 text-ink-soft sm:text-xl" style={{ borderColor: accent, background: "#F7F6F2" }}>
                “الفرحة الحقيقية في التفاصيل الصغيرة اللي بتجمعنا.”
              </blockquote>
            </div>
            <div className="col-span-12">
              <GalleryOrFallback photos={photos?.slice(2)} fallback={["✨", "🥂"]} />
            </div>
          </div>

          <StageNav step={step} onBack={() => setStep(0)} onNext={() => { setStep(2); fx.pop("confetti"); }} nextLabel="صفحة الختام" />
        </div>
      ) : null}

      {step === 2 ? (
        <div className="scene-enter relative overflow-hidden rounded-[2px] border-2 border-ink bg-ink p-8 text-paper shadow-hard sm:p-14">
          <p className="text-xs font-black tracking-[.4em] text-paper/60">BACK COVER</p>
          <h3 className="mt-6 font-display text-[clamp(4rem,18vw,10rem)] leading-[.85] text-white">شكراً</h3>
          <p className="mt-6 max-w-xl whitespace-pre-wrap break-words text-balance text-xl font-bold leading-10 text-paper/85">
            {config.closing || "شكرًا لإنك جزء من الحكاية — فرحة ديجيتال."}
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-4 border-t-2 border-paper/20 pt-6">
            <span className="font-display text-3xl" style={{ color: accent }}>FARHA DIGITAL</span>
            {extraUrl ? <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-lime btn-sm rounded-[2px]">الرابط الإضافي ↗</a> : null}
            <ReplayButton onReplay={() => setStep(0)} />
          </div>
          <div className="mt-6"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Cinematic Experience                                             */
/* ------------------------------------------------------------------ */

function CinematicSlideshow({ photos }: { photos?: { id: string; url: string; caption?: string }[] }) {
  const slides = useMemo(() => {
    const real = (photos ?? []).filter((p) => p.url);
    return real.length > 0
      ? real.slice(0, 5).map((p) => ({ url: p.url, caption: p.caption ?? "" }))
      : [
          { url: "", caption: "🎬" },
          { url: "", caption: "🍿" },
          { url: "", caption: "✨" },
        ];
  }, [photos]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), 2800);
    return () => window.clearInterval(id);
  }, [slides.length]);

  const current = slides[index];
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[1.6rem] border-2 border-white/25 bg-[#0B1B33]">
      {current.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={current.url + index} src={current.url} alt={current.caption} referrerPolicy="no-referrer" className="kenburns h-full w-full object-cover" />
      ) : (
        <div key={index} className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_35%,#274B8F_0%,#0B1B33_70%)] text-8xl">
          <span className="xmas-twinkle">{current.caption}</span>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 p-4">
        {slides.map((_, i) => (
          <button key={i} type="button" aria-label={`المشهد ${i + 1}`} onClick={() => setIndex(i)} className={`h-2 rounded-full transition-all ${i === index ? "w-7 bg-lime" : "w-2 bg-white/60"}`} />
        ))}
      </div>
    </div>
  );
}

export function CinematicExperienceTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [step, setStep] = useState(0);
  const fx = useSceneFx("stars");
  const photos = config.gallery ?? config.photos;
  const heroImage = config.photoUrl || photos?.[0]?.url;

  return (
    <div className="relative w-full">
      <Burst fire={fx.fire} effect={fx.effect} count={40} />

      {step === 0 ? (
        <div className="relative flex min-h-[640px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-black p-0 text-center text-white shadow-hard">
          {heroImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={heroImage} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover opacity-70" />
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,#1D3D7A_0%,#0B1B33_55%,#050A16_100%)]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/25 to-black/80" />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-7 bg-black" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-7 bg-black" />

          <div className="relative z-10 px-6">
            <p className="text-[11px] font-black tracking-[.5em] text-[#9FD8FF]">PRESENTS</p>
            <h2 className="xmas-name mt-5 max-w-full text-balance font-display text-[clamp(3.2rem,12vw,7rem)] leading-[.95] text-white">
              {recipient || "CINEMA"}
            </h2>
            <p className="mx-auto mt-5 max-w-md text-balance text-lg font-bold leading-9 text-white/85">
              تجربة سينمائية خاصة من {sender || "فريق فرحة ديجيتال"}
            </p>
            <button type="button" onClick={() => { setStep(1); fx.pop("stars"); playSound("open"); }} className="btn btn-lime btn-lg mt-9">
              ▶ شغّل التجربة
            </button>
          </div>
          <div className="absolute bottom-10 z-10"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="scene-enter rounded-[2rem] border-2 border-ink bg-[#08111F] p-5 shadow-hard sm:p-8">
          <CinematicSlideshow photos={photos} />
          <p className="mx-auto mt-6 max-w-xl whitespace-pre-wrap break-words text-balance text-center text-xl font-bold leading-10 text-white/90">
            {message || "مشهد تلو الآخر... لحظات تتحرك وتتحفر في الذاكرة."}
          </p>
          <StageNav dark step={step} onBack={() => setStep(0)} onNext={() => { setStep(2); fx.pop("stars"); }} nextLabel="المشهد الختامي ✨" />
        </div>
      ) : null}

      {step === 2 ? (
        <div className="relative flex min-h-[600px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-[radial-gradient(circle_at_50%_15%,#173B6E_0%,#08111F_55%,#02060D_100%)] p-8 text-center text-white shadow-hard">
          <span className="xmas-twinkle relative text-7xl">🎬</span>
          <h3 className="xmas-name relative mt-6 font-display text-[clamp(2.6rem,9vw,5rem)] leading-none">THE END</h3>
          <p className="relative mt-3 font-display text-3xl text-[#9FD8FF]">إلى اللقاء في المشهد القادم</p>
          <p className="relative mx-auto mt-6 max-w-lg whitespace-pre-wrap break-words text-balance text-xl font-bold leading-10 text-white/85">{config.closing || "شكرًا لمشاهدتكم — فرحة ديجيتال."}</p>
          {extraUrl ? <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-lime btn-lg relative mt-8">🎁 مشاهدة الرابط الخاص</a> : null}
          <ReplayButton dark onReplay={() => setStep(0)} />
          <div className="relative mt-6"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Minimal Luxury                                                   */
/* ------------------------------------------------------------------ */

export function MinimalLuxuryTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [step, setStep] = useState(0);
  const fx = useSceneFx("stars");
  const initial = (recipient || "F").trim().charAt(0);

  return (
    <div className="relative w-full">
      <Burst fire={fx.fire} effect={fx.effect} count={26} />

      {step === 0 ? (
        <div className="scene-enter relative flex min-h-[620px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-[#F7F5EF] p-8 text-center shadow-hard">
          <div className="pointer-events-none absolute inset-4 rounded-[1.6rem] border border-[#B79B5E]/55" />
          <p className="relative text-[11px] font-black tracking-[.55em] text-[#8d8266]">FOR YOU</p>
          <span className="relative mt-8 grid size-28 place-items-center rounded-full border border-[#B79B5E] bg-white font-display text-6xl text-[#3A362C] shadow-[0_10px_30px_rgba(58,54,44,.08)]">{initial}</span>
          <h2 className="relative mt-8 max-w-full break-words font-display text-[clamp(2.8rem,10vw,5.2rem)] font-normal leading-[1.05] text-[#2C2920]">
            {recipient || "صديقنا العزيز"}
          </h2>
          <span className="relative mt-6 block h-px w-24 bg-[#B79B5E]" />
          <p className="relative mt-6 max-w-sm text-balance text-base font-semibold leading-8 text-[#6E6757]">
            دعوة هادئة وأنيقة من {sender || "فرحة ديجيتال"} — التفاصيل البسيطة هي الأرقى دائمًا.
          </p>
          <button type="button" onClick={() => { setStep(1); fx.pop("stars"); playSound("pop"); }} className="relative mt-9 border-b-2 border-ink pb-1 font-display text-2xl text-ink transition hover:text-[#8A6A1F]">
            افتح الدعوة
          </button>
          <div className="relative mt-8"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="scene-enter rounded-[2rem] border-2 border-ink bg-white p-7 shadow-hard sm:p-12">
          <div className="mx-auto max-w-md">
            <div className="space-y-4 text-start">
              <div className="flex items-baseline justify-between gap-4 border-b border-ink/15 pb-3">
                <span className="text-xs font-black tracking-widest text-muted">إلى</span>
                <span className="min-w-0 truncate font-display text-2xl">{recipient}</span>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-ink/15 pb-3">
                <span className="text-xs font-black tracking-widest text-muted">من</span>
                <span className="min-w-0 truncate font-display text-2xl">{sender}</span>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-ink/15 pb-3">
                <span className="text-xs font-black tracking-widest text-muted">المناسبة</span>
                <span className="min-w-0 truncate text-sm font-bold">لحظة راقية</span>
              </div>
            </div>

            {config.photoUrl || config.gallery?.[0]?.url ? (
              <Photo src={config.photoUrl || config.gallery?.[0]?.url} emoji="🤍" className="mx-auto mt-8 aspect-[4/5] w-full max-w-xs overflow-hidden rounded-[1.4rem] border border-[#B79B5E]/60" />
            ) : null}

            <p className="mt-8 whitespace-pre-wrap break-words text-balance text-center text-xl font-semibold leading-[2.1] text-[#332F25]">
              {message || "بكل الود والاحترام، يسعدنا مشاركتكم هذه اللحظة الهادئة والجميلة."}
            </p>

            <div className="mt-9 flex items-center justify-center gap-3">
              <span className="h-px w-16 bg-[#B79B5E]" />
              <span className="font-display text-2xl text-[#8A6A1F]">{sender || "فرحة"}</span>
              <span className="h-px w-16 bg-[#B79B5E]" />
            </div>
          </div>
          <StageNav step={step} onBack={() => setStep(0)} onNext={() => { setStep(2); fx.pop("stars"); }} nextLabel="الختام" />
        </div>
      ) : null}

      {step === 2 ? (
        <div className="scene-enter relative flex min-h-[560px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-[#F7F5EF] p-8 text-center shadow-hard">
          <span className="relative text-6xl">🤍</span>
          <h3 className="relative mt-7 font-display text-[clamp(2.6rem,9vw,4.6rem)] font-normal leading-tight text-[#2C2920]">شكرًا لكم</h3>
          <span className="relative mt-5 block h-px w-28 bg-[#B79B5E]" />
          <p className="relative mx-auto mt-6 max-w-lg whitespace-pre-wrap break-words text-balance text-xl font-semibold leading-10 text-[#6E6757]">
            {config.closing || "دمتم بخير وفرح — Minimal Luxury من فرحة ديجيتال."}
          </p>
          {extraUrl ? <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ink btn-lg relative mt-8">الرابط الخاص ↗</a> : null}
          <ReplayButton onReplay={() => setStep(0)} />
          <div className="relative mt-6"><SceneDots count={3} index={step} onPick={setStep} /></div>
        </div>
      ) : null}
    </div>
  );
}
