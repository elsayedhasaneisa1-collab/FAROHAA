"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

function isIosBrowserTab() {
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !standalone;
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}
import { Download, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { getInstallAvailable, promptInstall, setDeferredPrompt, subscribeInstall, type BeforeInstallPromptEvent } from "@/lib/pwa-store";
import { playSound } from "@/lib/sound";

/** Registers the service worker and captures the install prompt. Renders nothing. */
export function PwaRegister() {
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      playSound("success");
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  return null;
}

export function InstallButton({
  className = "btn btn-white btn-sm",
  label = "ثبّت التطبيق",
  showIosHint = false,
}: {
  className?: string;
  label?: string;
  showIosHint?: boolean;
}) {
  const available = useSyncExternalStore(subscribeInstall, getInstallAvailable, () => false);
  const iosHint = useSyncExternalStore(noopSubscribe, isIosBrowserTab, () => false);
  const [busy, setBusy] = useState(false);

  if (available) {
    return (
      <button
        type="button"
        data-sound="none"
        disabled={busy}
        className={className}
        onClick={async () => {
          setBusy(true);
          playSound("pop");
          const outcome = await promptInstall();
          setBusy(false);
          playSound(outcome === "accepted" ? "success" : "tap");
        }}
      >
        <Download className="size-4" />
        {label}
      </button>
    );
  }

  if (iosHint && showIosHint) {
    return (
      <p className="rounded-2xl border-2 border-dashed border-ink bg-white/70 px-3 py-2 text-xs font-bold leading-6 text-ink-soft">
        على آيفون: من زر المشاركة في Safari اختار «إضافة إلى الشاشة الرئيسية» عشان تثبّت التطبيق.
      </p>
    );
  }

  return null;
}

export function OfflineActions() {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => false);

  useEffect(() => {
    if (!online) return;
    const id = window.setTimeout(() => window.location.replace("/"), 900);
    return () => window.clearTimeout(id);
  }, [online]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" data-sound="pop" onClick={() => window.location.reload()} className="btn btn-flame">
        <RefreshCw className="size-4" /> جرّب تاني
      </button>
      <span className={`chip ${online ? "bg-lime" : "bg-white"}`}>
        {online ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}
        {online ? "رجع النت! بنرجّعك..." : "لسه مفيش نت"}
      </span>
    </div>
  );
}
