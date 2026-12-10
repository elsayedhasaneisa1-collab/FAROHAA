"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle, Share2 } from "lucide-react";
import { playSound } from "@/lib/sound";
import { getTemplate } from "@/lib/templates";

/** Post-open sharing row that keeps the share copy specific to the gift's template. */
export function GiftShare({ recipient, templateId }: { recipient: string; templateId: string }) {
  const [copied, setCopied] = useState(false);
  const template = getTemplate(templateId);
  const title = `هدية ${template.name} من فرحة ديجيتال`;

  function currentUrl() {
    return typeof window !== "undefined" ? window.location.href : "";
  }

  function shareText() {
    return `هدية ${template.name} من فرحة ديجيتال لـ ${recipient || "صديقك"} 🎁 افتحها:`;
  }

  function openWhatsApp() {
    const url = currentUrl();
    if (!url) return;
    playSound("pop");
    window.open(`https://wa.me/?text=${encodeURIComponent(`${shareText()} ${url}`)}`, "_blank", "noopener,noreferrer");
  }

  async function nativeShare() {
    const url = currentUrl();
    if (!url) return;
    playSound("pop");
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text: shareText(), url });
        return;
      } catch {
        // User cancelled or native share failed — fall through to copy.
      }
    }
    await copyLink();
  }

  async function copyLink() {
    const url = currentUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      playSound("pop");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard can be unavailable on insecure webviews; the URL remains in the address bar.
    }
  }

  return (
    <div className="mt-6 flex min-w-0 flex-wrap items-center justify-center gap-2">
      <button type="button" onClick={openWhatsApp} className="btn btn-lime btn-sm">
        <MessageCircle className="size-4 shrink-0" />
        شارك على واتساب
      </button>
      <button type="button" onClick={nativeShare} className="btn btn-white btn-sm">
        <Share2 className="size-4 shrink-0" />
        مشاركة
      </button>
      <button type="button" onClick={copyLink} className="btn btn-white btn-sm" aria-live="polite">
        {copied ? <Check className="size-4 shrink-0" /> : <Copy className="size-4 shrink-0" />}
        {copied ? "اتنسخ الرابط" : "نسخ الرابط"}
      </button>
    </div>
  );
}
