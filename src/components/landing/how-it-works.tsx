"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, Copy, Heart, Send, HeartHandshake, WandSparkles } from "lucide-react";
import { Burst, Reveal } from "@/components/motion";
import { Chip } from "@/components/ui";
import { GIFT_EFFECTS, MESSAGE_IDEAS, OCCASIONS, REACTIONS } from "@/lib/gifts";
import { playSound } from "@/lib/sound";

const STEPS = [
  { n: "01", title: "قول لمين وليه", text: "اكتب اسم المستلم واختار المناسبة. جرّب تغيّرها هنا.", icon: HeartHandshake, tone: "bg-lilac", stage: "#C9B8FF" },
  { n: "02", title: "اكتب كلامك وضيف لمستك", text: "رسالة من قلبك أو «ألهمني»، وتأثير فتح يطير أول ما تتفتح.", icon: WandSparkles, tone: "bg-peach", stage: "#FFD1BD" },
  { n: "03", title: "ابعت واستنى الرد", text: "شارك الرابط، وأول ما يفتحها هيوصلك رد فعله.", icon: Send, tone: "bg-mint", stage: "#BDF3D6" },
];
const STEP_MS = 7000;
const DEMO_OCCASIONS = OCCASIONS.slice(0, 5);

export function HowItWorks() {
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [occasion, setOccasion] = useState(DEMO_OCCASIONS[0]);
  const [ideaIndex, setIdeaIndex] = useState(0);
  const [typing, setTyping] = useState({ key: "", count: 0 });
  const [effect, setEffect] = useState("confetti");
  const [fire, setFire] = useState(0);
  const [copied, setCopied] = useState(false);
  const [reaction, setReaction] = useState("");
  const [reactFire, setReactFire] = useState(0);
  const progressRef = useRef(0);
  const hovering = useRef(false);
  const holdTimer = useRef(0);

  // Autoplay with a resumable progress bar.
  useEffect(() => {
    if (paused) return;
    let frame = 0;
    let start = performance.now() - (progressRef.current / 100) * STEP_MS;
    let shown = -1;
    const loop = (now: number) => {
      const pct = ((now - start) / STEP_MS) * 100;
      if (pct >= 100) {
        start = now;
        progressRef.current = 0;
        setProgress(0);
        setActive((a) => (a + 1) % STEPS.length);
      } else {
        progressRef.current = pct;
        const rounded = Math.floor(pct);
        if (rounded !== shown) {
          shown = rounded;
          setProgress(rounded);
        }
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [paused, active]);

  // Typewriter for step 2: the text to type is derived; only the counter lives in state.
  const ideas = MESSAGE_IDEAS[occasion] ?? MESSAGE_IDEAS["مناسبة خاصة"];
  const fullText = ideas[ideaIndex % ideas.length];
  const typeKey = `${active}-${occasion}-${ideaIndex}`;
  if (typing.key !== typeKey) setTyping({ key: typeKey, count: 0 });
  const typed = fullText.slice(0, typing.count);

  useEffect(() => {
    if (active !== 1) return;
    const id = window.setInterval(() => {
      setTyping((prev) => (prev.key !== typeKey || prev.count >= fullText.length ? prev : { ...prev, count: prev.count + 2 }));
    }, 28);
    return () => window.clearInterval(id);
  }, [active, typeKey, fullText.length]);

  function hold() {
    setPaused(true);
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      if (!hovering.current) setPaused(false);
    }, 12000);
  }

  function go(index: number) {
    progressRef.current = 0;
    setProgress(0);
    setActive((index + STEPS.length) % STEPS.length);
    hold();
  }

  function onTabsKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") go(active + 1);
    if (event.key === "ArrowRight") go(active - 1);
  }

  const step = STEPS[active];

  return (
    <section id="how" className="mx-auto max-w-7xl scroll-mt-24 overflow-x-clip px-4 py-20 sm:px-5 lg:py-24">
      <Reveal className="text-center">
        <Chip tone="lime">ببساطة · جرّبها بنفسك</Chip>
        <h2 className="mt-5 font-display text-[clamp(2.4rem,5vw,4rem)]">من فكرة صغيرة لفرحة كبيرة.</h2>
        <p className="mx-auto mt-3 max-w-xl text-lg text-ink-soft">تلات خطوات، وكل خطوة تقدر تلعب فيها هنا قبل ما تبدأ.</p>
      </Reveal>

      <Reveal className="mt-12">
        <div
          className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-8"
          onPointerEnter={(e) => { if (e.pointerType === "mouse") { hovering.current = true; setPaused(true); } }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") { hovering.current = false; setPaused(false); } }}
        >
          <div role="tablist" aria-label="خطوات عمل الهدية" onKeyDown={onTabsKey} className="grid min-w-0 grid-cols-3 gap-2 lg:flex lg:flex-col lg:gap-3">
            {STEPS.map((item, i) => {
              const selected = i === active;
              const Icon = item.icon;
              return (
                <button
                  key={item.n}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="how-stage"
                  data-sound="pop"
                  onClick={() => go(i)}
                  className={`relative min-w-0 overflow-hidden rounded-2xl border-2 border-ink p-2.5 text-start transition duration-300 sm:p-3 lg:rounded-3xl lg:p-5 ${
                    selected ? "bg-ink text-paper shadow-hard" : "bg-white hover:-translate-y-0.5 hover:shadow-hard-sm"
                  }`}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className={`grid size-9 shrink-0 place-items-center rounded-xl border-2 border-ink lg:size-12 ${selected ? "bg-lime text-ink" : item.tone}`}>
                      <Icon className="size-4 lg:size-5" />
                    </span>
                    <span className="hidden font-display text-lg opacity-60 lg:block">{item.n}</span>
                  </span>
                  <span className="mt-2 block font-display text-[13px] leading-tight sm:text-base lg:mt-4 lg:text-2xl">{item.title}</span>
                  <span className={`mt-1 hidden text-sm leading-6 lg:block ${selected ? "text-paper/70" : "text-ink-soft"}`}>{item.text}</span>
                  <span className={`absolute inset-x-0 bottom-0 h-1.5 ${selected ? "bg-white/20" : "bg-ink/10"}`}>
                    <span className="block h-full bg-flame" style={{ width: selected ? `${progress}%` : i < active ? "100%" : "0%", transition: selected ? "none" : "width .4s" }} />
                  </span>
                </button>
              );
            })}
          </div>

          <div id="how-stage" role="tabpanel" className="relative min-h-[470px] min-w-0 overflow-hidden rounded-[2rem] border-2 border-ink p-4 shadow-hard-lg transition-colors duration-700 sm:p-8" style={{ backgroundColor: step.stage }}>
            <span className="spin-slow absolute -end-6 -top-6 font-display text-8xl text-ink/10">✳</span>
            <div key={active} className="rise-in relative mx-auto max-w-md">
              <p className="mb-4 flex items-center gap-2 text-sm font-bold lg:hidden"><span className="font-display">{step.n}</span> {step.text}</p>

              {active === 0 ? (
                <div className="rounded-[1.5rem] border-2 border-ink bg-white p-5 shadow-hard">
                  <p className="label">إلى</p>
                  <div className="field flex items-center"><span className="caret font-bold">مريم</span></div>
                  <p className="label mt-4">المناسبة</p>
                  <div className="flex flex-wrap gap-2">
                    {DEMO_OCCASIONS.map((item) => (
                      <button key={item} type="button" data-sound="pop" aria-pressed={occasion === item} onClick={() => { setOccasion(item); setIdeaIndex(0); hold(); }} className={`chip transition duration-200 ${occasion === item ? "-rotate-2 bg-ink text-paper shadow-hard-sm" : "bg-white hover:-translate-y-0.5"}`}>
                        {item}
                      </button>
                    ))}
                  </div>
                  <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-ink-soft"><Check className="size-4 text-flame" /> هدية لـ مريم بمناسبة <b className="text-ink">{occasion}</b></p>
                </div>
              ) : null}

              {active === 1 ? (
                <div className="relative overflow-hidden rounded-[1.5rem] border-2 border-ink bg-white p-5 shadow-hard">
                  <Burst fire={fire} effect={effect} count={26} spread={0.6} />
                  <div className="flex items-center justify-between gap-3">
                    <p className="label mb-0">رسالتك</p>
                    <button type="button" data-sound="pop" onClick={() => { setIdeaIndex((i) => i + 1); hold(); }} className="btn btn-lilac btn-sm"><WandSparkles className="size-4" /> ألهمني</button>
                  </div>
                  <p className="caret mt-3 min-h-20 rounded-2xl border-2 border-ink bg-paper p-3 text-sm leading-7">{typed}</p>
                  <p className="label mt-4">تأثير الفتح</p>
                  <div className="grid grid-cols-3 gap-2">
                    {GIFT_EFFECTS.map((item) => (
                      <button key={item.id} type="button" data-sound="pop" aria-pressed={effect === item.id} onClick={() => { setEffect(item.id); setFire((f) => f + 1); hold(); }} className={`rounded-xl border-2 border-ink py-2 text-xs font-bold transition active:scale-95 ${effect === item.id ? "bg-ink text-paper shadow-hard-sm" : "bg-white hover:-translate-y-0.5"}`}>
                        {item.emoji} {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {active === 2 ? (
                <div className="space-y-3">
                  <div className="rounded-[1.5rem] border-2 border-ink bg-white p-4 shadow-hard">
                    <p className="label">رابط الهدية</p>
                    <div className="flex min-w-0 items-center gap-2">
                      <span dir="ltr" className="field min-w-0 flex-1 truncate text-xs text-muted">farha.digital/g/•••••••••</span>
                      <button type="button" data-sound="pop" onClick={() => { setCopied(true); hold(); window.setTimeout(() => setCopied(false), 1600); }} className="btn btn-lime btn-sm shrink-0">
                        {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "اتنسخ" : "انسخ"}
                      </button>
                    </div>
                  </div>
                  <div className="relative overflow-hidden rounded-[1.5rem] border-2 border-ink bg-lime p-4 shadow-hard">
                    <Burst fire={reactFire} effect="hearts" count={20} spread={0.5} />
                    <p className="flex items-center gap-2 font-bold"><Heart className="size-4 fill-flame" /> مريم فتحت هديتك!</p>
                    <p className="mt-1 text-xs font-semibold text-ink-soft">دلوقتي · {occasion}</p>
                    <div className="mt-3 flex gap-2">
                      {REACTIONS.map((item) => (
                        <button key={item} type="button" data-sound="none" aria-pressed={reaction === item} onClick={() => { setReaction(item); setReactFire((f) => f + 1); playSound("success"); hold(); }} className={`grid size-10 place-items-center rounded-xl border-2 border-ink text-xl transition duration-200 active:scale-90 ${reaction === item ? "-rotate-6 scale-110 bg-white shadow-hard-sm" : "bg-white/70 hover:-translate-y-1"}`}>
                          {item}
                        </button>
                      ))}
                    </div>
                    {reaction ? (
                      <p className="rise-in mt-3 rounded-xl border-2 border-ink bg-white p-2 text-sm font-bold">وصلك رد مريم {reaction} «أحلى هدية في حياتي!»</p>
                    ) : (
                      <p className="mt-3 text-xs font-semibold text-ink-soft">خليك مكان مريم: اختار رياكشن وشوف الرد بيوصلك إزاي.</p>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
