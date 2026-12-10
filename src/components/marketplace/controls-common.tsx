"use client";

import { useRef, useState, useTransition, type ChangeEvent } from "react";
import { ImagePlus, Loader2, Star, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";

// ---------------------------------------------------------------------------
// Image uploaders (real uploads through /api/marketplace/upload)
// ---------------------------------------------------------------------------

export function ImageUploader({
  value,
  onChange,
  kind = "product",
  label = "ارفع صورة",
  className = "",
}: {
  value: string;
  onChange: (url: string) => void;
  kind?: "product" | "logo" | "proof";
  label?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("kind", kind);
      const res = await fetch("/api/marketplace/upload", { method: "POST", body });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? "فشل الرفع");
      } else {
        onChange(data.url as string);
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      {value ? (
        <div className="relative overflow-hidden rounded-2xl border-2 border-ink shadow-hard-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="معاينة" className="max-h-56 w-full object-cover" />
          <button
            type="button"
            onClick={() => onChange("")}
            className="absolute end-2 top-2 grid size-9 place-items-center rounded-full border-2 border-ink bg-peach shadow-hard-sm transition hover:rotate-90"
            aria-label="إزالة الصورة"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink/50 bg-paper px-4 py-6 text-sm font-bold text-ink-soft transition hover:border-ink hover:bg-white disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-6 animate-spin text-flame" /> : <ImagePlus className="size-6" />}
          {busy ? "جاري الرفع..." : label}
        </button>
      )}
      {error ? <p className="mt-1.5 text-xs font-bold text-flame">{error}</p> : null}
    </div>
  );
}

export function MultiImageUploader({
  values,
  onChange,
  kind = "product",
  max = 8,
}: {
  values: string[];
  onChange: (urls: string[]) => void;
  kind?: "product" | "logo";
  max?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    const uploaded: string[] = [];
    for (const file of files.slice(0, max - values.length)) {
      try {
        const body = new FormData();
        body.append("file", file);
        body.append("kind", kind);
        const res = await fetch("/api/marketplace/upload", { method: "POST", body });
        const data = await res.json();
        if (res.ok && data.ok) uploaded.push(data.url as string);
        else setError(data.error ?? "فشل رفع بعض الصور");
      } catch {
        setError("تعذر رفع بعض الصور");
      }
    }
    if (uploaded.length) onChange([...values, ...uploaded].slice(0, max));
    setBusy(false);
  }

  return (
    <div>
      <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFiles} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {values.map((url, i) => (
          <div key={`${url}-${i}`} className="relative aspect-square overflow-hidden rounded-2xl border-2 border-ink shadow-hard-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`صورة المنتج ${i + 1}`} className="h-full w-full object-cover" />
            {i === 0 ? <span className="chip absolute start-1.5 top-1.5 bg-lime !px-2 !py-0.5 text-[10px]">الرئيسية</span> : null}
            <button
              type="button"
              onClick={() => onChange(values.filter((_, idx) => idx !== i))}
              className="absolute end-1.5 top-1.5 grid size-7 place-items-center rounded-full border-2 border-ink bg-peach"
              aria-label="حذف الصورة"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {values.length < max ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-ink/50 bg-paper text-xs font-bold text-ink-soft transition hover:border-ink hover:bg-white disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-5 animate-spin text-flame" /> : <ImagePlus className="size-5" />}
            {busy ? "رفع..." : "أضف صور"}
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-1.5 text-xs font-bold text-flame">{error}</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Interactive star input
// ---------------------------------------------------------------------------

export function StarsInput({ value, onChange, size = 34 }: { value: number; onChange: (v: number) => void; size?: number }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex items-center gap-1" dir="ltr" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((i) => {
        const active = i <= (hover || value);
        return (
          <button
            key={i}
            type="button"
            onClick={() => onChange(i)}
            onMouseEnter={() => setHover(i)}
            aria-label={`${i} نجوم`}
            className="transition hover:scale-110"
          >
            <Star style={{ width: size, height: size }} className={active ? "fill-flame text-flame" : "text-ink/25"} />
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Delete / confirm action button with real server action + router refresh
// ---------------------------------------------------------------------------

export function ConfirmActionButton({
  action,
  confirmText = "متأكد من تنفيذ هذه العملية؟",
  children,
  className = "btn btn-white btn-sm !text-flame",
  title,
}: {
  action: () => Promise<{ ok: boolean; error?: string }>;
  confirmText?: string;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleClick() {
    if (!window.confirm(confirmText)) return;
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "فشلت العملية");
      else router.refresh();
    });
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" onClick={handleClick} disabled={pending} className={className} title={title}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : children}
      </button>
      {error ? <span className="text-xs font-bold text-flame">{error}</span> : null}
    </span>
  );
}

export function DeleteIconButton({ onDelete, label = "حذف" }: { onDelete: () => Promise<{ ok: boolean; error?: string }>; label?: string }) {
  return (
    <ConfirmActionButton
      action={onDelete}
      confirmText="سيتم حذف هذا العنصر نهائياً. متابعة؟"
      className="grid size-9 place-items-center rounded-full border-2 border-ink bg-peach shadow-hard-sm transition hover:-translate-y-0.5"
    >
      <Trash2 className="size-4" />
      <span className="sr-only">{label}</span>
    </ConfirmActionButton>
  );
}
