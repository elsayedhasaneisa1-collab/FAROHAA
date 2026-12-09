import type { ReactNode } from "react";

const CHIP_TONES = { white: "bg-white", lime: "bg-lime", flame: "bg-flame", lilac: "bg-lilac", peach: "bg-peach", mint: "bg-mint", ink: "bg-ink text-paper" } as const;

export function Logo({ className = "", swing = false }: { className?: string; swing?: boolean }) {
  return <span className={`inline-flex items-center gap-2.5 ${swing ? "swing-host" : ""} ${className}`}><span className={`grid size-10 place-items-center rounded-xl border-2 border-ink bg-flame shadow-hard-sm ${swing ? "swing" : "-rotate-6"}`}><svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="#151311" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 10h17v11h-17zM2.5 7h19v4h-19zM12 7v14M12 7C5 7 5 2.5 8.2 2.5 10.4 2.5 12 7 12 7ZM12 7c0-4.5 1.6-4.5 3.8-4.5C19 2.5 19 7 12 7Z" /></svg></span><span className="font-display text-[1.6rem] leading-none whitespace-nowrap">فرحة ديجيتال</span></span>;
}

export function Chip({ children, tone = "white", className = "" }: { children: ReactNode; tone?: keyof typeof CHIP_TONES; className?: string }) {
  return <span className={`chip ${CHIP_TONES[tone]} ${className}`}>{children}</span>;
}

export function StatCard({ label, value, hint, tone = "bg-white" }: { label: string; value: string; hint?: string; tone?: string }) {
  return <div className={`card p-5 ${tone}`}><p className="text-sm font-bold text-ink-soft">{label}</p><p className="mt-3 font-display text-[2.6rem] leading-none tabular-nums">{value}</p>{hint ? <p className="mt-2 text-xs font-semibold text-muted">{hint}</p> : null}</div>;
}
