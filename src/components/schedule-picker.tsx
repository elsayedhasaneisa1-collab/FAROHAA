"use client";

import { useState } from "react";
import { CalendarClock, ChevronLeft, ChevronRight, X } from "lucide-react";

const WEEKDAYS = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const TIME_SLOTS = [9, 12, 15, 18, 20, 22];
const dateFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });
const monthFormat = new Intl.DateTimeFormat("ar-EG", { month: "long", year: "numeric" });

type Draft = { year: number; month: number; day: number; hour: number; minute: number };

function draftFrom(date: Date): Draft {
  return { year: date.getFullYear(), month: date.getMonth(), day: date.getDate(), hour: date.getHours(), minute: date.getMinutes() };
}

export function SchedulePicker({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [view, setView] = useState<{ year: number; month: number } | null>(null);
  const [nowMs, setNowMs] = useState(0);

  function openPicker() {
    // All time reads happen in the click handler, keeping render pure.
    const base = value ? new Date(value) : new Date(Date.now() + 20 * 3600_000);
    setDraft(draftFrom(base));
    setView({ year: base.getFullYear(), month: base.getMonth() });
    setNowMs(Date.now());
    setOpen(true);
  }

  const cells = (() => {
    if (!view) return [] as (number | null)[];
    const firstWeekday = new Date(view.year, view.month, 1).getDay();
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    return [...Array.from({ length: firstWeekday }, () => null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)] as (number | null)[];
  })();

  function isPastDay(day: number) {
    if (!view || !nowMs) return false;
    return new Date(view.year, view.month, day, 23, 59).getTime() < nowMs;
  }

  function shiftMonth(delta: number) {
    setView((v) => {
      const current = v ?? { year: new Date().getFullYear(), month: new Date().getMonth() };
      const d = new Date(current.year, current.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function applyQuick(iso: string) {
    onChange(iso);
    setOpen(false);
  }

  const selectedDate = draft ? new Date(draft.year, draft.month, draft.day, draft.hour, draft.minute, 0, 0) : null;
  const validDraft = selectedDate !== null && !Number.isNaN(selectedDate.getTime()) && selectedDate.getTime() > nowMs + 30_000;

  function confirm() {
    if (!selectedDate || !validDraft) return;
    onChange(selectedDate.toISOString());
    setOpen(false);
  }

  const quick = [
    { label: "بعد ساعة", run: () => applyQuick(new Date(Date.now() + 3600_000).toISOString()) },
    {
      label: "الليلة 8",
      run: () => {
        const d = new Date();
        d.setHours(20, 0, 0, 0);
        if (d.getTime() < Date.now() + 30_000) d.setDate(d.getDate() + 1);
        applyQuick(d.toISOString());
      },
    },
    {
      label: "بكره 9 الصبح",
      run: () => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        d.setHours(9, 0, 0, 0);
        applyQuick(d.toISOString());
      },
    },
    {
      label: "بعد 3 أيام 8م",
      run: () => {
        const d = new Date();
        d.setDate(d.getDate() + 3);
        d.setHours(20, 0, 0, 0);
        applyQuick(d.toISOString());
      },
    },
  ];

  return (
    <div>
      <button type="button" onClick={openPicker} className="field flex items-center justify-between gap-3 text-start" aria-haspopup="dialog" aria-expanded={open}>
        <span className="flex min-w-0 items-center gap-2">
          <CalendarClock className="size-5 shrink-0 text-flame" />
          <span className={`truncate ${value ? "font-bold" : "text-muted"}`}>{value ? dateFormat.format(new Date(value)) : "اختر التاريخ والوقت (اختياري)"}</span>
        </span>
        {value ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="امسح الميعاد"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                onChange("");
              }
            }}
            className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-white transition hover:bg-flame"
          >
            <X className="size-4" />
          </span>
        ) : null}
      </button>

      {open && draft && view ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="اختيار ميعاد الفتح">
          <button type="button" aria-label="إغلاق التقويم" className="absolute inset-0 cursor-default bg-ink/50 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className="rise-in relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[2rem] border-2 border-ink bg-paper p-5 shadow-hard-lg sm:rounded-[2rem] sm:p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl">ميعاد فتح الهدية</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="grid size-10 place-items-center rounded-full border-2 border-ink bg-white transition hover:rotate-90">
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {quick.map((q) => (
                <button key={q.label} type="button" onClick={q.run} className="chip bg-white transition hover:-translate-y-0.5 hover:bg-lime">
                  {q.label}
                </button>
              ))}
            </div>

            <div className="mt-5 rounded-3xl border-2 border-ink bg-white p-4">
              <div className="flex items-center justify-between">
                <button type="button" onClick={() => shiftMonth(-1)} aria-label="الشهر السابق" className="grid size-9 place-items-center rounded-full border-2 border-ink bg-paper transition hover:bg-lime">
                  <ChevronRight className="size-4" />
                </button>
                <p className="font-display text-xl">{monthFormat.format(new Date(view.year, view.month, 1))}</p>
                <button type="button" onClick={() => shiftMonth(1)} aria-label="الشهر التالي" className="grid size-9 place-items-center rounded-full border-2 border-ink bg-paper transition hover:bg-lime">
                  <ChevronLeft className="size-4" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-muted">
                {WEEKDAYS.map((d) => (
                  <span key={d} className="py-1">{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {cells.map((day, i) =>
                  day === null ? (
                    <span key={`empty-${i}`} />
                  ) : (
                    <button
                      key={day}
                      type="button"
                      disabled={isPastDay(day)}
                      onClick={() => setDraft((d) => (d ? { ...d, day } : d))}
                      className={`grid aspect-square place-items-center rounded-xl border-2 text-sm font-bold tabular-nums transition ${
                        draft.day === day && draft.month === view.month && draft.year === view.year
                          ? "border-ink bg-flame text-ink shadow-hard-sm"
                          : isPastDay(day)
                            ? "cursor-not-allowed border-transparent text-muted/40"
                            : "border-transparent hover:-translate-y-0.5 hover:border-ink hover:bg-lime"
                      }`}
                    >
                      {day}
                    </button>
                  ),
                )}
              </div>

              <p className="label mt-5">الساعة</p>
              <div className="grid grid-cols-3 gap-2">
                {TIME_SLOTS.map((hour) => (
                  <button
                    key={hour}
                    type="button"
                    onClick={() => setDraft((d) => (d ? { ...d, hour } : d))}
                    className={`rounded-xl border-2 border-ink py-2 text-sm font-bold tabular-nums transition active:scale-95 ${
                      draft.hour === hour ? "bg-ink text-paper shadow-hard-sm" : "bg-paper hover:-translate-y-0.5 hover:bg-lime"
                    }`}
                  >
                    {String(hour).padStart(2, "0")}:00
                  </button>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <label htmlFor="custom-time" className="text-xs font-bold text-muted">وقت مخصص</label>
                <input
                  id="custom-time"
                  type="time"
                  dir="ltr"
                  value={`${String(draft.hour).padStart(2, "0")}:${String(draft.minute).padStart(2, "0")}`}
                  onChange={(e) => {
                    const [h, min] = e.target.value.split(":").map(Number);
                    setDraft((d) => (d ? { ...d, hour: Number.isFinite(h) ? h : d.hour, minute: Number.isFinite(min) ? min : 0 } : d));
                  }}
                  className="field ms-auto w-36 py-2 text-center"
                />
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <button type="button" onClick={confirm} disabled={!validDraft} className="btn btn-flame flex-1">
                اعتمد الميعاد
              </button>
              {value ? (
                <button type="button" onClick={() => { onChange(""); setOpen(false); }} className="btn btn-white">
                  بدون ميعاد
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
