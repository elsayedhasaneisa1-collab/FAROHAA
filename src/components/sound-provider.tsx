"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  hydrateSoundPreference,
  isSoundEnabled,
  playSound,
  setSoundEnabled,
  subscribeSound,
  unlockAudio,
  type SoundName,
} from "@/lib/sound";

const INTERACTIVE =
  'button, a[href], summary, [role="button"], [role="switch"], [role="tab"], [role="radio"], [role="menuitem"], input[type="checkbox"], input[type="radio"], label[for]';

const SOUND_NAMES: SoundName[] = ["tap", "toggle", "pop", "boing", "success", "error", "open", "send", "whoosh"];

function soundFor(element: HTMLElement): SoundName | null {
  const custom = element.dataset.sound;
  if (custom === "none") return null;
  if (custom && (SOUND_NAMES as string[]).includes(custom)) return custom as SoundName;
  return "tap";
}

/** Global touch feedback: one soft tick for every interactive element across the platform. */
export function SoundProvider() {
  useEffect(() => {
    hydrateSoundPreference();

    const handlePointer = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      unlockAudio();
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(INTERACTIVE) : null;
      if (!target || target.matches(":disabled") || target.getAttribute("aria-disabled") === "true") return;
      const name = soundFor(target);
      if (name) playSound(name);
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("button, a[href], summary, [role='button']") : null;
      if (!target || event.repeat) return;
      const name = soundFor(target);
      if (name) playSound(name);
    };

    document.addEventListener("pointerdown", handlePointer, { capture: true, passive: true });
    document.addEventListener("keydown", handleKey, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointer, true);
      document.removeEventListener("keydown", handleKey, true);
    };
  }, []);

  return null;
}

export function SoundToggle({ className = "btn btn-white btn-sm", compact = false }: { className?: string; compact?: boolean }) {
  const enabled = useSyncExternalStore(subscribeSound, isSoundEnabled, () => true);
  const label = enabled ? "كتم الأصوات" : "تشغيل الأصوات";

  return (
    <button
      type="button"
      data-sound="none"
      onClick={() => setSoundEnabled(!enabled)}
      aria-pressed={enabled}
      aria-label={label}
      title={label}
      className={className}
    >
      {enabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
      {compact ? null : <span>{enabled ? "الصوت شغّال" : "الصوت مقفول"}</span>}
    </button>
  );
}
