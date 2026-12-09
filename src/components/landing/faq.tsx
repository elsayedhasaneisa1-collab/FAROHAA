"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Reveal } from "@/components/motion";
import { playSound } from "@/lib/sound";

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-4">
      {items.map((item, index) => {
        const open = openIndex === index;
        const panelId = `faq-panel-${index}`;
        return (
          <Reveal key={item.q} delay={index * 50}>
            <div className={`card overflow-hidden transition-colors duration-500 ${open ? "bg-lilac/50" : "bg-white"}`}>
              <h3>
                <button
                  type="button"
                  data-sound="none"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => {
                    setOpenIndex(open ? null : index);
                    playSound(open ? "tap" : "pop");
                  }}
                  className="flex w-full items-center justify-between gap-4 p-5 text-start font-display text-xl"
                >
                  <span>{item.q}</span>
                  <span className={`grid size-9 shrink-0 place-items-center rounded-full border-2 border-ink transition-all duration-500 ${open ? "rotate-45 bg-lime" : "bg-white"}`}>
                    <Plus className="size-5" />
                  </span>
                </button>
              </h3>
              <div id={panelId} role="region" className={`acc-body ${open ? "open" : ""}`}>
                <div className="acc-inner">
                  <p className="acc-content px-5 pb-5 leading-8 text-ink-soft">{item.a}</p>
                </div>
              </div>
            </div>
          </Reveal>
        );
      })}
    </div>
  );
}
