"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowLeft, ExternalLink, Gift, Plus, Trash2, Pencil } from "lucide-react";
import { deleteGiftAction } from "@/app/gift-actions";
import { CopyButton } from "@/components/copy-button";
import { Chip } from "@/components/ui";
import { playSound } from "@/lib/sound";
import { getTemplate } from "@/lib/templates";
import type { GiftRow } from "@/lib/gift-rows";

type Filter = "all" | "opened" | "waiting" | "scheduled";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "opened", label: "اتفتحت" },
  { key: "waiting", label: "مستنيّة" },
  { key: "scheduled", label: "مجدولة" },
];

const dayFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" });
const unlockFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });

function matches(gift: GiftRow, filter: Filter) {
  if (filter === "opened") return !!gift.openedAt;
  if (filter === "waiting") return !gift.openedAt && !gift.isLocked;
  if (filter === "scheduled") return gift.isLocked;
  return true;
}

export function GiftsList({ items, origin, showHeader = true }: { items: GiftRow[]; origin: string; showHeader?: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const visible = items.filter((gift) => matches(gift, filter));

  function remove(id: string) {
    if (!window.confirm("متأكد إنك عايز تمسح الهدية؟ الرابط هيبطل يشتغل.")) return;
    setBusy(id);
    startTransition(async () => {
      const result = await deleteGiftAction(id);
      if (!result.ok) {
        window.alert(result.error);
        playSound("error");
      } else {
        playSound("pop");
      }
      setBusy(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {showHeader ? (
        <>
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Chip tone="lilac">منك وليهم ♥ · Christmas Magic</Chip>
              <h1 className="mt-4 font-display text-[clamp(2.4rem,4vw,3.5rem)]">هداياك اللي فرّحت حد.</h1>
              <p className="mt-2 text-ink-soft">تابع مين فتح هديته، وشوف ردودهم أول بأول.</p>
            </div>
            <Link href="/dashboard/new" className="btn btn-flame"><Plus className="size-5" /> هدية جديدة</Link>
          </header>
          <div className="flex flex-wrap gap-2" role="group" aria-label="فلترة الهدايا">
            {FILTERS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={filter === option.key}
                onClick={() => {
                  setFilter(option.key);
                  playSound("tap");
                }}
                className={`btn btn-sm ${filter === option.key ? "btn-ink" : "btn-white"}`}
              >
                {option.label}
                <span className="tabular-nums opacity-70">{items.filter((gift) => matches(gift, option.key)).length}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {visible.length === 0 ? (
        <div className="card rise-in grid place-items-center gap-4 border-dashed p-12 text-center">
          <span className="grid size-20 animate-wiggle place-items-center rounded-[1.5rem] border-2 border-ink bg-lime shadow-hard-sm">
            <Gift className="size-10" />
          </span>
          <h2 className="font-display text-3xl">{items.length === 0 ? "لسه ما عملتش أول هدية." : "مفيش هدايا هنا لسه."}</h2>
          <p className="max-w-sm leading-7 text-ink-soft">جرّب سحر الكريسماس: ليلة ثلجية، رسالة سانتا، صندوق هدية، وأمنية من القلب.</p>
          <Link href="/dashboard/new" className="btn btn-flame">اصنع هدية <ArrowLeft className="size-4" /></Link>
        </div>
      ) : (
        <div key={filter} className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((gift, index) => {
            const template = getTemplate(gift.template);
            const url = `${origin}/g/${gift.token}`;
            return (
              <article key={gift.id} className="card tilt rise-in flex flex-col overflow-hidden" style={{ animationDelay: `${index * 70}ms` }}>
                <div className="relative flex min-h-32 items-center justify-between border-b-2 border-ink px-6" style={{ background: template.pageBg }}>
                  <span className="float-soft text-6xl" style={{ animationDelay: `${index * -0.7}s` }}>{template.emoji}</span>
                  <span className="chip bg-white">{template.name}</span>
                  {gift.reaction ? (
                    <span className="rise-in absolute -bottom-6 start-5 grid size-12 place-items-center rounded-full border-2 border-ink bg-white text-2xl shadow-hard-sm" title="رد المستلم">
                      {gift.reaction}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col p-6 pt-8">
                  <p className="text-sm font-bold text-muted">إلى</p>
                  <h3 className="mt-1 font-display text-3xl">{gift.recipientName}</h3>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {gift.isLocked && gift.unlockAt ? (
                      <span className="chip bg-lilac" suppressHydrationWarning>⏳ تتفتح {unlockFormat.format(new Date(gift.unlockAt))}</span>
                    ) : gift.openedAt ? (
                      <span className="chip bg-lime">اتفتحت ♥</span>
                    ) : (
                      <span className="chip bg-peach">لسه مستنيّة</span>
                    )}
                  </div>
                  {gift.reply ? (
                    <blockquote className="mt-4 rounded-2xl border-2 border-ink bg-paper p-3 text-sm leading-6">«{gift.reply}»</blockquote>
                  ) : null}
                  <p className="mt-3 text-xs font-semibold text-muted" suppressHydrationWarning>اتعملت {dayFormat.format(new Date(gift.createdAt))}</p>
                  <div className="mt-6 flex flex-wrap gap-2 border-t-2 border-ink pt-5">
                    <Link href={`/dashboard/new?edit=${gift.id}`} className="btn btn-lilac btn-sm"><Pencil className="size-4" />عدّل الهدية</Link>
                    <CopyButton text={url} label="انسخ الرابط" />
                    <Link href={`/g/${gift.token}`} target="_blank" className="btn btn-white btn-sm"><ExternalLink className="size-4" /> شاهد</Link>
                    <button
                      type="button"
                      onClick={() => remove(gift.id)}
                      disabled={pending && busy === gift.id}
                      aria-label={`احذف هدية ${gift.recipientName}`}
                      className="btn btn-white btn-sm ms-auto"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
