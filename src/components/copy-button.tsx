"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { playSound } from "@/lib/sound";

export function CopyButton({
  text,
  label = "نسخ",
  className = "",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      playSound("pop");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      playSound("error");
    }
  }

  return (
    <button type="button" data-sound="none" onClick={handleCopy} className={`btn btn-white btn-sm ${className}`}>
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      {copied ? "اتنسخ" : label}
    </button>
  );
}
