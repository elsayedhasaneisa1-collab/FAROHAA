import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

// Seller workspace local primitives (kept separate from marketing ui.tsx).
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="mb-2 text-sm font-black text-flame">{eyebrow}</p> : null}
        <h1 className="font-display text-[clamp(2rem,4.2vw,3.2rem)] leading-[1.06]">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm font-semibold leading-7 text-ink-soft">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCardLite({
  icon: Icon,
  label,
  value,
  hint,
  tone = "bg-white",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}) {
  return (
    <div className="card flex items-start gap-4 p-5">
      <span className={`grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-ink shadow-hard-sm ${tone}`}>
        <Icon className="size-6" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-black text-ink-soft">{label}</p>
        <p className="mt-1 truncate font-display text-[2rem] leading-none tabular-nums">{value}</p>
        {hint ? <p className="mt-1.5 truncate text-[11px] font-bold text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

export function Th({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <th scope="col" className={`whitespace-nowrap px-4 py-3 text-start font-display text-base ${className}`}>{children}</th>;
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`px-4 py-3.5 align-middle text-sm font-semibold ${className}`}>{children}</td>;
}
