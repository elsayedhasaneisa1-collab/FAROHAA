"use client";

import { useState } from "react";
import { GiftBoxArt } from "@/components/motion";
import type { EffectId, GiftConfig } from "@/lib/templates";

type Celebrate = (effect?: EffectId) => void;

/* ---------------- Birthday: cake with blowable candles ---------------- */

function CakeStage({ age, celebrate }: { age?: number; celebrate: Celebrate }) {
  const [blown, setBlown] = useState(false);
  const candles = Math.max(1, Math.min(7, Math.round(age ?? 3)));
  const xs = Array.from({ length: candles }, (_, i) => 92 + (i * 56) / Math.max(1, candles - 1));

  return (
    <div className="flex flex-col items-center py-1">
      <svg viewBox="0 0 240 210" className="w-60 drop-shadow-[5px_6px_0_rgba(21,19,17,0.18)] sm:w-64" role="img" aria-label="كعكة عيد ميلاد">
        {/* plate */}
        <ellipse cx="120" cy="186" rx="96" ry="14" fill="#FFFFFF" stroke="#151311" strokeWidth="4" />
        {/* bottom tier */}
        <rect x="42" y="122" width="156" height="62" rx="16" fill="#FF8FB3" stroke="#151311" strokeWidth="4" />
        <path d="M42 138 q12 16 26 0 t26 0 t26 0 t26 0 t26 0 t26 0 v-16 h-156 Z" fill="#FFF3F7" stroke="#151311" strokeWidth="3" />
        {/* top tier */}
        <rect x="66" y="84" width="108" height="46" rx="14" fill="#FFD45E" stroke="#151311" strokeWidth="4" />
        <path d="M66 98 q11 14 22 0 t22 0 t22 0 t22 0 t20 0 v-14 h-108 Z" fill="#FFF7D6" stroke="#151311" strokeWidth="3" />
        {/* candles */}
        {xs.map((x, i) => (
          <g key={i}>
            <rect x={x - 4} y="46" width="8" height="40" rx="3" fill={i % 2 ? "#C9B8FF" : "#7FD1FF"} stroke="#151311" strokeWidth="2.5" />
            <line x1={x} y1="46" x2={x} y2="38" stroke="#151311" strokeWidth="2.5" strokeLinecap="round" />
            {!blown ? (
              <g className="candle-flame" style={{ transformOrigin: `${x}px 34px` }}>
                <ellipse cx={x} cy="30" rx="6" ry="9" fill="#FFB02E" stroke="#151311" strokeWidth="2" />
                <ellipse cx={x} cy="32" rx="2.6" ry="4" fill="#FFF3B0" />
              </g>
            ) : (
              <circle className="candle-smoke" cx={x} cy="30" r="5" fill="#9A948A" opacity="0.55" />
            )}
          </g>
        ))}
      </svg>
      <button
        type="button"
        data-sound="success"
        onClick={() => {
          if (blown) {
            celebrate("confetti");
            return;
          }
          setBlown(true);
          celebrate("confetti");
        }}
        className="btn btn-ink btn-sm mt-1"
      >
        {blown ? "اتمنّيت! 🎉" : "اطفِ الشموع 🕯️"}
      </button>
      {age ? <span className="chip mt-3 bg-white">{age} سنة حلوة 🎂</span> : null}
    </div>
  );
}

/* ---------------- Love: beating heart + optional photo ---------------- */

function LoveStage({ photoUrl, celebrate }: { photoUrl?: string; celebrate: Celebrate }) {
  return (
    <div className="flex flex-col items-center gap-4 py-1">
      {photoUrl ? (
        <div className="-rotate-2 rounded-3xl border-2 border-ink bg-white p-2 shadow-hard-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl} alt="صورة خاصة من المرسل" referrerPolicy="no-referrer" className="size-40 rounded-2xl object-cover sm:size-44" />
        </div>
      ) : null}
      <button
        type="button"
        data-sound="pop"
        onClick={() => celebrate("hearts")}
        aria-label="دوس على القلب"
        className="heart-beat relative grid size-40 place-items-center transition-transform active:scale-90 sm:size-44"
      >
        <svg viewBox="0 0 100 100" className="size-full drop-shadow-[5px_7px_0_rgba(21,19,17,0.25)]">
          <path
            d="M50 90 C18 66 7 49 7 32 C7 17 19 9 31 9 C40 9 47 14 50 22 C53 14 60 9 69 9 C81 9 93 17 93 32 C93 49 82 66 50 90 Z"
            fill="#E23E6B"
            stroke="#151311"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path d="M30 30 C26 34 25 40 27 45" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </button>
      <p className="text-sm font-bold text-ink-soft">دوس على القلب يطلع حب أكتر</p>
    </div>
  );
}

/* ---------------- Thanks: gold seal stamping ---------------- */

function ThanksStage({ headline, celebrate }: { headline?: string; celebrate: Celebrate }) {
  const [stamped, setStamped] = useState(false);
  return (
    <div className="flex flex-col items-center gap-3 py-1">
      <button
        type="button"
        data-sound="success"
        onClick={() => {
          setStamped(true);
          celebrate("stars");
        }}
        aria-label="دوس على الختم الذهبي"
        className={`relative grid size-44 place-items-center transition-transform active:scale-95 ${stamped ? "seal-stamp" : "float-soft"}`}
      >
        <svg viewBox="0 0 120 130" className="size-full drop-shadow-[4px_6px_0_rgba(21,19,17,0.2)]">
          <path d="M42 86 L30 124 L48 114 L60 126 L72 114 L90 124 L78 86 Z" fill="#FF5A36" stroke="#151311" strokeWidth="4" strokeLinejoin="round" />
          <circle cx="60" cy="56" r="44" fill="#E8B84B" stroke="#151311" strokeWidth="4" />
          <circle cx="60" cy="56" r="34" fill="none" stroke="#151311" strokeWidth="2.5" strokeDasharray="3 6" strokeLinecap="round" />
          <path
            d="M60 34 L66 48 L81 49 L69 59 L73 74 L60 66 L47 74 L51 59 L39 49 L54 48 Z"
            fill="#151311"
            stroke="#151311"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {headline ? <p className="max-w-xs text-center font-display text-2xl leading-snug">«{headline}»</p> : null}
      <p className="text-sm font-bold text-ink-soft">{stamped ? "الختم اتطبع ✓" : "دوس على الختم الذهبي"}</p>
    </div>
  );
}

/* ---------------- Success: trophy ---------------- */

function SuccessStage({ headline, celebrate }: { headline?: string; celebrate: Celebrate }) {
  return (
    <div className="flex flex-col items-center gap-3 py-1">
      <button type="button" data-sound="success" onClick={() => celebrate("stars")} aria-label="دوس على الكأس" className="trophy-shine relative grid w-44 place-items-center transition-transform active:scale-95 sm:w-48">
        <svg viewBox="0 0 160 158" className="w-full drop-shadow-[5px_7px_0_rgba(21,19,17,0.2)]">
          <path d="M44 22 H24 a20 20 0 0 0 22 34" fill="none" stroke="#151311" strokeWidth="6" strokeLinecap="round" />
          <path d="M116 22 h20 a20 20 0 0 1 -22 34" fill="none" stroke="#151311" strokeWidth="6" strokeLinecap="round" />
          <path d="M44 18 h72 v44 a36 36 0 0 1 -72 0 Z" fill="#FFD45E" stroke="#151311" strokeWidth="5" strokeLinejoin="round" />
          <path d="M80 34 l5 11 12 1 -9 8 3 12 -11 -6 -11 6 3 -12 -9 -8 12 -1 Z" fill="#151311" />
          <rect x="72" y="98" width="16" height="20" rx="3" fill="#E8B84B" stroke="#151311" strokeWidth="4" />
          <rect x="48" y="116" width="64" height="16" rx="8" fill="#FF5A36" stroke="#151311" strokeWidth="4" />
          <rect x="40" y="132" width="80" height="12" rx="6" fill="#151311" />
        </svg>
      </button>
      {headline ? (
        <span className="chip bg-ink px-5 py-2 text-base text-paper">
          <span>{headline}</span>
        </span>
      ) : null}
      <p className="text-sm font-bold text-ink-soft">دوس على الكأس واطلب النجوم</p>
    </div>
  );
}

/* ---------------- Surprise: classic gift box ---------------- */

function SurpriseStage({ celebrate }: { celebrate: Celebrate }) {
  return (
    <div className="flex flex-col items-center gap-3 py-2">
      <button type="button" data-sound="boing" onClick={() => celebrate("confetti")} aria-label="دوس على الصندوق" className="animate-wiggle transition-transform active:scale-90">
        <GiftBoxArt className="h-40 w-44 sm:h-44 sm:w-48" />
      </button>
      <p className="text-sm font-bold text-ink-soft">دوس على الصندوق تاني للمزيد من الكونفيتي</p>
    </div>
  );
}

export function TemplateStage({ templateId, config, celebrate }: { templateId: string; config?: GiftConfig | null; celebrate: Celebrate }) {
  if (templateId === "birthday") return <CakeStage age={config?.age} celebrate={celebrate} />;
  if (templateId === "love") return <LoveStage photoUrl={config?.photoUrl} celebrate={celebrate} />;
  if (templateId === "thanks") return <ThanksStage headline={config?.headline} celebrate={celebrate} />;
  if (templateId === "success") return <SuccessStage headline={config?.headline} celebrate={celebrate} />;
  return <SurpriseStage celebrate={celebrate} />;
}
