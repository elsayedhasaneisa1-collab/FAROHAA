"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Loader2, Upload } from "lucide-react";
import { Burst } from "@/components/motion";
import { prepareImageForUpload } from "@/lib/prepare-image";

export type TplProps = {
  recipient: string;
  sender: string;
  message: string;
  config: import("@/lib/templates").GiftConfig;
  extraUrl?: string;
};

export function useFx(initial = "confetti") {
  const [fire, setFire] = useState(0);
  const [effect, setEffect] = useState(initial);
  const pop = (next?: string) => {
    if (next) setEffect(next);
    setFire((f) => f + 1);
  };
  return { fire, effect, pop };
}

export function Fx({ fire, effect, count = 34 }: { fire: number; effect: string; count?: number }) {
  return <Burst fire={fire} effect={effect} count={count} spread={0.85} />;
}

export function SceneDots({ count, index, onPick }: { count: number; index: number; onPick?: (i: number) => void }) {
  return (
    <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          tabIndex={onPick ? 0 : -1}
          onClick={() => onPick?.(i)}
          className={`h-2.5 rounded-full border border-ink transition-all duration-300 ${i === index ? "w-7 bg-flame" : "w-2.5 bg-white/80 hover:bg-lime"}`}
        />
      ))}
    </div>
  );
}

export function ProgressBar({ index, count, tone = "bg-flame" }: { index: number; count: number; tone?: string }) {
  return (
    <div className="h-3 w-full overflow-hidden rounded-full border-2 border-ink bg-white">
      <div className={`h-full ${tone} transition-[width] duration-500 ease-out`} style={{ width: `${Math.min(100, ((index + 1) / count) * 100)}%` }} />
    </div>
  );
}

export function TplNav({
  onBack,
  onNext,
  nextLabel = "التالي",
  backLabel = "السابق",
  nextDisabled,
  nextTone = "btn-flame",
  hideBack,
}: {
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  backLabel?: string;
  nextDisabled?: boolean;
  nextTone?: string;
  hideBack?: boolean;
}) {
  return (
    <div className="mt-6 flex items-center justify-between gap-3">
      {!hideBack && onBack ? (
        <button type="button" onClick={onBack} className="btn btn-white btn-sm">
          <ArrowRight className="size-4" /> {backLabel}
        </button>
      ) : (
        <span />
      )}
      {onNext ? (
        <button type="button" onClick={onNext} disabled={nextDisabled} className={`btn btn-sm ${nextTone}`}>
          {nextLabel} <ArrowLeft className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

export function Photo({
  src,
  alt = "",
  emoji = "🖼️",
  className = "",
  imgClassName = "",
  fallbackClass = "",
}: {
  src?: string;
  alt?: string;
  emoji?: string;
  className?: string;
  imgClassName?: string;
  fallbackClass?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      <div className={`overflow-hidden ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      </div>
    );
  }
  return (
    <div className={`grid place-items-center bg-gradient-to-br from-paper-2 to-lilac/60 ${className} ${fallbackClass}`}>
      <span className="drop-shadow-sm" style={{ fontSize: "3.4rem", lineHeight: 1 }}>{emoji}</span>
    </div>
  );
}

const ALLOWED_CLIENT_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "image/avif"]);
const MAX_CLIENT_BYTES = 8 * 1024 * 1024;

export type UploadPurpose =
  | "gift_photo"
  | "memory_photo"
  | "customization_photo"
  | "template_cover"
  | "library_asset"
  | "avatar";

export function UploadImage({
  onUploaded,
  label = "رفع صورة",
  compact = false,
  purpose = "gift_photo",
}: {
  onUploaded: (url: string) => void;
  label?: string;
  compact?: boolean;
  purpose?: UploadPurpose;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (file.type && !ALLOWED_CLIENT_TYPES.has(file.type.toLowerCase())) {
      setError("JPG / PNG / WebP / GIF فقط");
      return;
    }
    if (file.size > MAX_CLIENT_BYTES) {
      setError("أقصى حجم 8MB");
      return;
    }
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const optimized = await prepareImageForUpload(file);
      const form = new FormData();
      form.append("file", optimized);
      form.append("purpose", purpose);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: string; sizeBytes?: number; deduplicated?: boolean };
      if (!res.ok || !data.url) throw new Error(data.error || "فشل الرفع");
      onUploaded(data.url);
      const ratio = data.sizeBytes ? Math.max(0, Math.round((1 - data.sizeBytes / file.size) * 100)) : 0;
      setSaved(data.deduplicated ? "نفس الصورة محفوظة بالفعل — بدون رفع جديد ✓" : ratio > 0 ? `اتحفظت الصورة بحجم أقل ${ratio}% ✓` : "اتحفظت على Supabase Storage ✓");
    } catch (e) {
      setError(e instanceof Error ? e.message : "فشل الرفع");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex max-w-full flex-col items-start gap-1.5">
      <label className={`btn btn-white btn-sm cursor-pointer ${compact ? "px-3" : ""}`}>
        {busy ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <Upload className="size-4 shrink-0" />}
        {busy ? "جاري الرفع..." : label}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          disabled={busy}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void handleFile(file);
          }}
        />
      </label>
      {error ? <p role="alert" className="max-w-full whitespace-normal break-words text-xs font-bold leading-5 text-flame">{error}</p> : null}
      {saved ? <p role="status" className="text-xs font-semibold leading-5 text-ink-soft">{saved}</p> : <p className="text-[10px] leading-5 text-muted">ضغط تلقائي · حتى 8MB · الصور المتحركة تتحول لصورة ثابتة</p>}
    </div>
  );
}

export function Scene({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`scene-enter w-full ${className}`}>{children}</div>;
}
