"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GIFT_EFFECTS } from "@/lib/gifts";

const COLORS = ["#FF5A36", "#D9FF4F", "#C9B8FF", "#FFB8D1", "#9FD8FF", "#BDF3D6"];

/** Fades + lifts content in once it scrolls into view. */
export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${shown ? "is-visible" : ""} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

export function RotatingWords({ words, className = "" }: { words: string[]; className?: string }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setIndex((i) => (i + 1) % words.length), 2200);
    return () => window.clearInterval(id);
  }, [words.length]);

  return (
    <span className={`relative inline-flex min-w-0 items-center justify-center overflow-hidden px-2 py-1 align-middle ${className}`} aria-live="polite">
      <span key={index} className="word-in whitespace-nowrap">{words[index]}</span>
    </span>
  );
}

type Piece = { id: string; x: number; y: number; r: number; d: number; s: number; c: string };

/** Deterministic pseudo-random in [0, 1): same burst looks the same on server and client. */
function jitter(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function makePieces(fire: number, count: number, spread: number): Piece[] {
  if (!fire) return [];
  return Array.from({ length: count }, (_, i) => {
    const seed = fire * 1000 + i;
    const angle = (Math.PI * 2 * i) / count + jitter(seed) * 0.6;
    const dist = (120 + jitter(seed + 1) * 240) * spread;
    return {
      id: `${fire}-${i}`,
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist - 80 * spread,
      r: jitter(seed + 2) * 720 - 360,
      d: jitter(seed + 3) * 0.18,
      s: 0.7 + jitter(seed + 4) * 0.9,
      c: COLORS[i % COLORS.length],
    };
  });
}

/** Celebration burst. Re-fires every time `fire` increments. */
export function Burst({
  fire,
  effect = "confetti",
  count = 36,
  fixed = false,
  spread = 1,
}: {
  fire: number;
  effect?: string;
  count?: number;
  fixed?: boolean;
  spread?: number;
}) {
  const pieces = useMemo(() => makePieces(fire, count, spread), [fire, count, spread]);

  if (!fire) return null;
  const isConfetti = effect !== "hearts" && effect !== "stars";

  return (
    <div aria-hidden="true" className={`pointer-events-none ${fixed ? "fixed" : "absolute"} inset-0 z-50 overflow-hidden`}>
      {pieces.map((p) => {
        const style = {
          "--x": `${p.x}px`,
          "--y": `${p.y}px`,
          "--r": `${p.r}deg`,
          "--d": `${p.d}s`,
          "--s": p.s,
          color: p.c,
          backgroundColor: isConfetti ? p.c : undefined,
        } as CSSProperties;
        return (
          <span key={p.id} className={`burst-piece ${isConfetti ? "confetti" : ""}`} style={style}>
            {effect === "hearts" ? "♥" : effect === "stars" ? "✦" : null}
          </span>
        );
      })}
    </div>
  );
}

export function GiftBoxArt({ className = "" }: { className?: string }) {
  return (
    <span className={`relative block rounded-[2rem] border-[3px] border-ink bg-flame shadow-hard ${className}`}>
      <span className="gift-ribbon-v" />
      <span className="gift-ribbon-h" />
      <span className="gift-bow" />
    </span>
  );
}

/** Interactive landing demo of the unwrap effects. */
export function EffectDemo() {
  const [effect, setEffect] = useState<string>("confetti");
  const [fire, setFire] = useState(0);

  function play(next?: string) {
    if (next) setEffect(next);
    setFire((f) => f + 1);
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-between gap-5">
      <div className="relative grid min-h-[230px] w-full flex-1 place-items-center overflow-hidden rounded-[1.75rem] border-2 border-dashed border-ink/40 lg:min-h-[320px]">
        <Burst fire={fire} effect={effect} count={30} spread={0.75} />
        <button
          key={fire}
          type="button"
          data-sound="pop"
          onClick={() => play()}
          aria-label="جرّب تأثير فتح الهدية"
          className={`relative ${fire ? "animate-shake" : "animate-wiggle"}`}
        >
          <GiftBoxArt className="h-32 w-36 sm:h-36 sm:w-40 lg:h-44 lg:w-48" />
        </button>
        <span className="caret absolute bottom-3 text-sm font-bold text-ink-soft">دوس على الهدية</span>
      </div>
      <div className="grid w-full min-w-0 grid-cols-3 gap-1.5 sm:gap-2">
        {GIFT_EFFECTS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-sound="pop"
            onClick={() => play(item.id)}
            aria-pressed={effect === item.id}
            className={`btn btn-sm w-full min-w-0 gap-1 px-1.5 text-xs sm:gap-2 sm:px-3 sm:text-[0.85rem] ${effect === item.id ? "btn-ink" : "btn-white"}`}
          >
            <span aria-hidden="true">{item.emoji}</span>
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
