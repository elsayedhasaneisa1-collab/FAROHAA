"use client";

import { memo, useId, type CSSProperties } from "react";

// Deterministic positions avoid hydration differences and keep the scene inexpensive.
const SNOW = Array.from({ length: 30 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: i % 6 === 0 ? 5 : i % 3 === 0 ? 3 : 2,
  duration: 10 + (i * 7) % 14,
  delay: -((i * 13) % 25),
  drift: ((i * 19) % 65) - 32,
  opacity: 0.18 + (i % 5) * 0.12,
}));

export const ChristmasSnow = memo(function ChristmasSnow() {
  return (
    <div className="cm-snow" aria-hidden="true">
      {SNOW.map((flake, i) => (
        <i key={i} style={{
          left: `${flake.left}%`, width: flake.size, height: flake.size,
          opacity: flake.opacity,
          "--snow-time": `${flake.duration}s`, "--snow-delay": `${flake.delay}s`,
          "--snow-drift": `${flake.drift}px`,
        } as CSSProperties} />
      ))}
    </div>
  );
});

const LIGHTS = [
  [180, 86], [162, 121], [199, 134], [140, 163], [182, 174], [217, 187],
  [126, 213], [162, 225], [204, 238], [240, 251], [105, 271], [141, 282],
  [180, 291], [221, 307], [263, 320], [83, 339], [126, 351], [167, 363], [211, 375], [254, 383],
];

export function ChristmasTree({ small = false }: { small?: boolean }) {
  const id = useId().replaceAll(":", "");
  return (
    <svg className={`cm-tree ${small ? "cm-tree--small" : ""}`} viewBox="0 0 360 460" fill="none" role="img" aria-label="شجرة كريسماس مضيئة بزينة ذهبية وحمراء">
      <defs>
        <linearGradient id={`${id}-pine`} x1="90" y1="80" x2="285" y2="340" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3b8067" /><stop offset=".45" stopColor="#15503f" /><stop offset="1" stopColor="#092c28" />
        </linearGradient>
        <linearGradient id={`${id}-ribbon`} x1="70" y1="0" x2="290" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8d6434" /><stop offset=".5" stopColor="#fbe9b5" /><stop offset="1" stopColor="#c69652" />
        </linearGradient>
        <radialGradient id={`${id}-red`} cx=".3" cy=".25" r=".8">
          <stop stopColor="#ffae9a" /><stop offset=".35" stopColor="#e76d56" /><stop offset="1" stopColor="#7e272d" />
        </radialGradient>
        <radialGradient id={`${id}-glow`}>
          <stop stopColor="#edd490" stopOpacity=".22" /><stop offset="1" stopColor="#edd490" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="180" cy="421" rx="144" ry="23" fill="#030d13" opacity=".5" />
      <ellipse cx="180" cy="424" rx="107" ry="10" fill="#b1d2ce" opacity=".13" />
      <rect x="163" y="356" width="34" height="66" rx="6" fill="#735037" />
      <path d="M180 203 53 391Q180 437 307 391L180 203Z" fill={`url(#${id}-pine)`} stroke="#50846b" strokeOpacity=".3" />
      <path d="M180 156 74 328Q180 369 286 328L180 156Z" fill={`url(#${id}-pine)`} stroke="#71a18a" strokeOpacity=".2" />
      <path d="M180 108 100 263Q180 299 260 263L180 108Z" fill={`url(#${id}-pine)`} stroke="#71a18a" strokeOpacity=".2" />
      <path d="M180 62 122 199Q180 225 238 199L180 62Z" fill={`url(#${id}-pine)`} stroke="#71a18a" strokeOpacity=".25" />
      <path d="M180 48 147 139Q180 154 213 139L180 48Z" fill={`url(#${id}-pine)`} />
      <path d="M153 124Q187 131 211 145M131 189Q190 206 245 249M108 265Q178 284 274 324M80 338Q171 363 291 386" stroke={`url(#${id}-ribbon)`} strokeWidth="2.8" strokeLinecap="round" />
      <path d="M154 130Q179 142 206 140M130 196Q178 225 235 220M105 279Q165 318 263 304M78 353Q169 412 285 389" stroke="#d9e6c8" strokeOpacity=".16" strokeWidth="1.5" />
      {[[157, 172, 8], [205, 209, 10], [138, 266, 10], [224, 283, 8], [116, 336, 11], [198, 349, 12], [251, 361, 8]].map(([x, y, r], i) => (
        <g key={i}>
          <path d={`M${x} ${y - r - 9}v7`} stroke="#b99254" strokeWidth="1.5" />
          <circle cx={x} cy={y} r={r} fill={`url(#${id}-red)`} />
          <circle cx={x - r / 3} cy={y - r / 3} r={r / 5} fill="#ffe8da" fillOpacity=".65" />
        </g>
      ))}
      {LIGHTS.map(([x, y], i) => (
        <g key={i} className="cm-tree-light" style={{ animationDelay: `${-i * .37}s` }}>
          <circle cx={x} cy={y} r="11" fill={`url(#${id}-glow)`} />
          <circle cx={x} cy={y} r={i % 3 ? 2 : 2.6} fill="#ffedbf" />
        </g>
      ))}
      <circle cx="180" cy="45" r="40" fill={`url(#${id}-glow)`} className="cm-tree-light" />
      <path d="m180 24 6 14 16 2-12 10 4 16-14-8-14 8 4-16-12-10 16-2 6-14Z" fill={`url(#${id}-ribbon)`} stroke="#ffe9b0" strokeWidth=".6" />
      <path d="M171 41h15l-6 12-9-12Z" fill="#ffefc2" opacity=".65" />
      {/* Small parcels at the foot of the tree. */}
      <g transform="translate(88 388) rotate(-7)">
        <rect width="51" height="39" rx="4" fill="#a6403e" stroke="#5b292c" />
        <rect x="-3" y="-4" width="57" height="10" rx="2" fill="#c5594c" />
        <path d="M24-4v43M0 21h51" stroke="#e6cb92" strokeWidth="6" />
      </g>
      <g transform="translate(226 399) rotate(8)">
        <rect width="47" height="30" rx="3" fill="#c2ad7b" /><path d="M22 0v30M0 13h47" stroke="#194f3b" strokeWidth="5" />
      </g>
    </svg>
  );
}

export function FestiveEnvelope({ opened }: { opened: boolean }) {
  return (
    <span className={`cm-envelope ${opened ? "is-open" : ""}`} aria-hidden="true">
      <span className="cm-envelope-back" />
      <span className="cm-envelope-letter"><span>NORTH POLE POST</span><i /><i /><b>✦</b></span>
      <span className="cm-envelope-pocket" />
      <span className="cm-envelope-flap" />
      <span className="cm-envelope-seal">✦</span>
      <span className="cm-envelope-address">Just for you</span>
    </span>
  );
}

export function ChristmasGiftBox({ phase }: { phase: "closed" | "untying" | "opening" | "revealed" }) {
  return (
    <span className={`cm-box-stage cm-box-stage--${phase}`} aria-hidden="true">
      <span className="cm-box-pool" />
      <span className="cm-box-rays" />
      <span className="cm-box">
        <span className="cm-box-front"><i /><b /></span>
        <span className="cm-box-side"><i /></span>
        <span className="cm-box-lid"><i /><b /><em /></span>
        <span className="cm-box-bow"><i /><b /><em /></span>
      </span>
      <span className="cm-box-spark cm-box-spark--one">✦</span>
      <span className="cm-box-spark cm-box-spark--two">✧</span>
    </span>
  );
}
