"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, CalendarClock, Check, ExternalLink, Link2, Share2, Sparkles, WandSparkles } from "lucide-react";
import { createGiftAction } from "@/app/gift-actions";
import { CopyButton } from "@/components/copy-button";
import { Burst } from "@/components/motion";
import { InstallButton } from "@/components/pwa";
import { SchedulePicker } from "@/components/schedule-picker";
import { Chip } from "@/components/ui";
import { playSound } from "@/lib/sound";
import { GIFT_EFFECTS, MESSAGE_IDEAS, OCCASIONS } from "@/lib/gifts";
import { TEMPLATES, getTemplate, type GiftConfig, type GiftTemplate } from "@/lib/templates";

const dateFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });

function StepTitle({ n, tone, children }: { n: number; tone: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`grid size-8 place-items-center rounded-full border-2 border-ink font-display text-lg ${tone}`}>{n}</span>
      <h2 className="font-display text-2xl">{children}</h2>
    </div>
  );
}

export function GiftBuilder({ sender, origin }: { sender: string; origin: string }) {
  const router = useRouter();
  const [templateId, setTemplateId] = useState<GiftTemplate["id"]>("birthday");
  const template = getTemplate(templateId);

  const [config, setConfig] = useState<GiftConfig>({});
  const [recipientName, setRecipientName] = useState("");
  const [senderName, setSenderName] = useState(sender);
  const [occasion, setOccasion] = useState<string>(template.occasion);
  const [message, setMessage] = useState("");
  const [surpriseUrl, setSurpriseUrl] = useState("");
  const [effect, setEffect] = useState<string>(template.effect);
  const [scheduled, setScheduled] = useState(false);
  const [unlockAt, setUnlockAt] = useState("");
  const [ideaIndex, setIdeaIndex] = useState(0);
  const [previewFire, setPreviewFire] = useState(0);
  const [created, setCreated] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const shareUrl = created ? `${origin}/g/${created}` : "";
  const progress = [recipientName.trim().length >= 2, senderName.trim().length >= 2, message.trim().length >= 10].filter(Boolean).length;
  const unlockLabel = unlockAt ? dateFormat.format(new Date(unlockAt)) : "";

  function selectTemplate(id: GiftTemplate["id"]) {
    const next = getTemplate(id);
    setTemplateId(id);
    setOccasion(next.occasion);
    setEffect(next.effect);
    setConfig({});
    playSound("pop");
  }

  function inspire() {
    const ideas = MESSAGE_IDEAS[occasion] ?? MESSAGE_IDEAS["مناسبة خاصة"];
    setMessage(ideas[ideaIndex % ideas.length]);
    setIdeaIndex((i) => i + 1);
    playSound("toggle");
  }

  function pickEffect(id: string) {
    setEffect(id);
    setPreviewFire((f) => f + 1);
    playSound("pop");
  }

  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "فرحة ديجيتال", text: `في هدية مخصوصة ليك يا ${recipientName}!`, url: shareUrl });
        playSound("send");
      } catch {
        // User closed the share sheet.
      }
      return;
    }
    await navigator.clipboard.writeText(shareUrl).catch(() => undefined);
    setShared(true);
    playSound("pop");
  }

  function reset() {
    setCreated(null);
    setRecipientName("");
    setMessage("");
    setSurpriseUrl("");
    setConfig({});
    setScheduled(false);
    setUnlockAt("");
    setShared(false);
  }

  function fail(text: string) {
    setError(text);
    playSound("error");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (scheduled && !unlockAt) {
      fail("اختار التاريخ والوقت من التقويم أو اقفل خيار الميعاد.");
      return;
    }
    startTransition(async () => {
      const result = await createGiftAction({
        template: templateId,
        config,
        recipientName,
        senderName,
        occasion,
        message,
        surpriseUrl,
        effect,
        unlockAt: scheduled ? unlockAt : "",
      });
      if (!result.ok) {
        fail(result.error);
        return;
      }
      setCreated(result.token ?? null);
      playSound("success");
      router.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  if (created) {
    return (
      <div className="relative mx-auto max-w-2xl py-8 text-center">
        <Burst fire={1} effect={effect} fixed count={56} />
        <div className="rise-in mx-auto grid size-28 place-items-center rounded-[2rem] border-2 border-ink text-7xl shadow-hard-lg" style={{ background: template.pageBg }}>
          <span className="animate-wiggle">{template.emoji}</span>
        </div>
        <Chip tone="peach" className="rise-in mt-9">{template.name} جاهزة ✓</Chip>
        <h1 className="rise-in mt-5 font-display text-[clamp(2.6rem,6vw,4.4rem)] leading-tight" style={{ animationDelay: "120ms" }}>
          هديتك جاهزة تفرّح حد!
        </h1>
        <p className="rise-in mx-auto mt-3 max-w-lg text-lg leading-8 text-ink-soft" style={{ animationDelay: "200ms" }}>
          ابعت الرابط لـ {recipientName}.{" "}
          {unlockLabel ? `الهدية هتفضل مقفولة بعدّاد تنازلي لحد ${unlockLabel} ⏳` : "أول ما يفتحها هتعرف من لوحة التحكم."}
        </p>
        <div className="card rise-in mt-9 p-6 sm:p-8" style={{ animationDelay: "280ms" }}>
          <p className="label">الرابط الخاص بهديتك</p>
          <p dir="ltr" className="mt-3 overflow-x-auto rounded-2xl border-2 border-ink bg-paper px-4 py-3 text-left text-sm font-bold">{shareUrl}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button type="button" data-sound="none" onClick={share} className="btn btn-flame btn-sm">
              <Share2 className="size-4" /> {shared ? "اتنسخ الرابط" : "شارك الهدية"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`في هدية ${template.name} مخصوصة ليك! افتحها هنا: ${shareUrl}`)}`}
              target="_blank"
              rel="noreferrer"
              data-sound="send"
              className="btn btn-lime btn-sm"
            >
              واتساب <ArrowLeft className="size-4" />
            </a>
            <CopyButton text={shareUrl} label="انسخ الرابط" />
            <Link href={`/g/${created}`} target="_blank" className="btn btn-white btn-sm">
              شوف الهدية <ExternalLink className="size-4" />
            </Link>
          </div>
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/dashboard/gifts" className="btn btn-ink">شوف كل هداياك</Link>
          <button type="button" onClick={reset} className="btn btn-white">اعمل هدية تانية</button>
          <InstallButton label="ثبّت فرحة ديجيتال كتطبيق" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header>
        <Chip tone="peach"><Sparkles className="size-3.5" /> استوديو الهدايا · ٥ قوالب مجانية فخمة</Chip>
        <h1 className="mt-4 font-display text-[clamp(2.5rem,5vw,4rem)] leading-tight">اختار قالب، واعمل فرحة.</h1>
        <p className="mt-2 text-lg text-ink-soft">خمسة قوالب جاهزة بمميزات تفاعلية — كلها مجانية.</p>
      </header>

      {/* Template gallery */}
      <section>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {TEMPLATES.map((item) => {
            const selected = item.id === templateId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTemplate(item.id)}
                aria-pressed={selected}
                className={`group relative flex min-h-[168px] flex-col overflow-hidden rounded-3xl border-2 border-ink p-4 text-start transition duration-200 ${
                  selected ? "-translate-y-1 shadow-hard" : "bg-white hover:-translate-y-1 hover:shadow-hard-sm"
                }`}
                style={selected ? { background: item.pageBg } : undefined}
              >
                <div className="flex w-full items-start justify-between">
                  <span className="grid size-12 place-items-center rounded-2xl border-2 border-ink bg-white text-3xl shadow-hard-sm transition group-hover:scale-110">{item.emoji}</span>
                  {selected ? (
                    <span className="grid size-7 place-items-center rounded-full border-2 border-ink bg-ink text-paper">
                      <Check className="size-4" />
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 font-display text-xl leading-tight">{item.name}</p>
                <p className="mt-1 text-[11px] font-bold leading-5 text-ink-soft">{item.tagline}</p>
              </button>
            );
          })}
        </div>
        <div key={templateId} className="rise-in mt-4 flex flex-wrap gap-2">
          {template.features.map((feature) => (
            <span key={feature} className="chip bg-white">
              <Sparkles className="size-3.5 text-flame" />
              {feature}
            </span>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-8 xl:grid-cols-[1fr_420px]">
        <form onSubmit={submit} className="card space-y-7 p-6 sm:p-8">
          <div>
            <div className="flex items-center justify-between text-sm font-bold">
              <span>جاهزية الهدية</span>
              <span className="tabular-nums">{progress}/3</span>
            </div>
            <div className="mt-2 h-4 overflow-hidden rounded-full border-2 border-ink bg-paper">
              <div className="h-full border-e-2 border-ink bg-flame transition-[width] duration-500 ease-out" style={{ width: `${(progress / 3) * 100}%` }} />
            </div>
          </div>

          <div>
            <StepTitle n={1} tone="bg-lilac">مين المحظوظ؟</StepTitle>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="recipient" className="label">اسم المستلم *</label>
                <input id="recipient" className="field" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} required minLength={2} maxLength={60} placeholder="مثلاً: مريم" />
              </div>
              <div>
                <label htmlFor="sender" className="label">اسمك أنت *</label>
                <input id="sender" className="field" value={senderName} onChange={(e) => setSenderName(e.target.value)} required minLength={2} maxLength={60} placeholder="مثلاً: أحمد" />
              </div>
            </div>
            <div className="mt-4">
              <span className="label">المناسبة</span>
              <div className="flex flex-wrap gap-2">
                {OCCASIONS.map((item) => (
                  <button key={item} type="button" data-sound="pop" aria-pressed={occasion === item} onClick={() => { setOccasion(item); setIdeaIndex(0); }} className={`chip transition duration-200 ${occasion === item ? "-rotate-2 bg-ink text-paper shadow-hard-sm" : "bg-white hover:-translate-y-0.5"}`}>
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {template.field ? (
              <div className="rise-in mt-4">
                <label htmlFor="template-field" className="label">{template.field.label}</label>
                {template.field.type === "number" ? (
                  <input
                    id="template-field"
                    type="number"
                    min={1}
                    max={120}
                    inputMode="numeric"
                    className="field"
                    value={config.age ?? ""}
                    onChange={(e) => setConfig((c) => ({ ...c, age: e.target.value ? Number(e.target.value) : undefined }))}
                    placeholder={template.field.placeholder}
                  />
                ) : (
                  <input
                    id="template-field"
                    type={template.field.type}
                    dir={template.field.type === "url" ? "ltr" : undefined}
                    className="field"
                    value={template.field.key === "photoUrl" ? config.photoUrl ?? "" : config.headline ?? ""}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        [template.field!.key]: template.field!.type === "number" ? Number(e.target.value) : e.target.value,
                      }))
                    }
                    placeholder={template.field.placeholder}
                    maxLength={template.field.type === "url" ? 1500 : 90}
                  />
                )}
              </div>
            ) : null}
          </div>

          <div className="border-t-2 border-dashed border-ink pt-6">
            <StepTitle n={2} tone="bg-peach">الكلام اللي من قلبك</StepTitle>
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between gap-3">
                <label htmlFor="message" className="label mb-0">رسالتك *</label>
                <button type="button" data-sound="pop" onClick={inspire} className="btn btn-lilac btn-sm">
                  <WandSparkles className="size-4" /> ألهمني
                </button>
              </div>
              <textarea
                key={ideaIndex}
                id="message"
                className={`field min-h-40 resize-y leading-8 ${ideaIndex ? "rise-in" : ""}`}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                minLength={10}
                maxLength={600}
                required
                placeholder="اكتب حاجة هتخلّيه يبتسم... أو دوس «ألهمني»"
              />
              <p className="mt-1 text-end text-xs font-bold text-muted">{message.length}/600</p>
            </div>
            <div className="mt-4">
              <label htmlFor="surprise" className="label">رابط مفاجأة (اختياري) <Link2 className="inline size-4" /></label>
              <input id="surprise" type="url" dir="ltr" className="field" value={surpriseUrl} onChange={(e) => setSurpriseUrl(e.target.value)} placeholder="https://... أغنية، فيديو، ألبوم صور" maxLength={1500} />
              <p className="mt-2 text-xs leading-6 text-muted">الرابط هيظهر بعد فتح الهدية. ضيف محتوى تملكه أو متاح للجميع.</p>
            </div>
          </div>

          <div className="border-t-2 border-dashed border-ink pt-6">
            <StepTitle n={3} tone="bg-mint">اللمسة السحرية والميعاد</StepTitle>
            <p className="mt-4 label">تأثير الفتح</p>
            <div className="grid grid-cols-3 gap-3">
              {GIFT_EFFECTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-sound="pop"
                  onClick={() => pickEffect(item.id)}
                  aria-pressed={effect === item.id}
                  className={`rounded-2xl border-2 border-ink px-3 py-3 text-sm font-bold transition duration-200 active:scale-95 ${effect === item.id ? "bg-ink text-paper shadow-hard-sm" : "bg-white hover:-translate-y-0.5"}`}
                >
                  <span className="block text-2xl">{item.emoji}</span>
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border-2 border-ink bg-paper p-4">
              <div className="flex items-center gap-3">
                <CalendarClock className="size-6 shrink-0" />
                <div>
                  <p className="font-bold">افتحها في ميعاد محدد</p>
                  <p className="text-xs font-semibold text-muted">تقويم احترافي + عدّاد تنازلي</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                data-sound="toggle"
                aria-checked={scheduled}
                aria-label="تفعيل ميعاد الفتح"
                onClick={() => {
                  setScheduled((s) => !s);
                  if (scheduled) setUnlockAt("");
                }}
                className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-ink transition-colors ${scheduled ? "bg-lime" : "bg-white"}`}
              >
                <span className={`absolute top-1/2 size-5 -translate-y-1/2 rounded-full border-2 border-ink bg-ink transition-all duration-300 ${scheduled ? "start-7" : "start-1"}`} />
              </button>
            </div>
            {scheduled ? (
              <div className="rise-in mt-3">
                <SchedulePicker value={unlockAt} onChange={setUnlockAt} />
              </div>
            ) : null}
          </div>

          {error ? <p role="alert" className="rise-in rounded-2xl border-2 border-ink bg-flame/25 p-3 text-sm font-bold">{error}</p> : null}
          <button disabled={pending} type="submit" data-sound="send" className="btn btn-flame btn-lg w-full">
            {pending ? "بنغلّف الهدية..." : `اصنع هدية ${template.name} مجاناً`}
            <ArrowLeft className="size-5" />
          </button>
          <p className="text-center text-xs font-bold text-muted">مجانية تماماً · من غير كارت بنكي · جاهزة فوراً</p>
        </form>

        <div className="xl:sticky xl:top-7">
          <p className="mb-4 flex items-center gap-2 font-bold">
            <span className="size-2.5 animate-pulse rounded-full bg-flame" /> معاينة مباشرة لهديتك
          </p>
          <div className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b-2 border-ink bg-paper-2 px-4 py-3">
              <span className="size-3 rounded-full border border-ink bg-flame" />
              <span className="size-3 rounded-full border border-ink bg-lime" />
              <span className="size-3 rounded-full border border-ink bg-white" />
              <span className="ms-auto text-xs font-bold text-muted">معاينة قالب {template.name}</span>
            </div>
            <div className="gift-card-pattern relative min-h-[480px] overflow-hidden p-6 transition-[background] duration-500" style={{ background: template.pageBg }}>
              <Burst fire={previewFire} effect={effect} count={24} spread={0.55} />
              <div key={templateId} className="rise-in rounded-[2rem] border-2 border-ink bg-white p-6 shadow-hard">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip" style={{ background: template.accent }}>{template.name}</span>
                  <span className="chip bg-white">{occasion}</span>
                  {unlockLabel ? <span className="chip rise-in bg-lime">⏳ {unlockLabel}</span> : null}
                </div>
                <div className="float-soft mt-8 text-center text-7xl">{template.emoji}</div>
                <p className="mt-7 text-center font-display text-3xl leading-tight">إلى {recipientName || "اسم الشخص الغالي"}،</p>
                <p className="mt-4 whitespace-pre-wrap break-words text-center leading-8 text-ink-soft">{message || "هنا هتظهر رسالتك الجميلة..."}</p>
                {config.age ? <p className="mt-4 text-center text-sm font-bold">🎂 {config.age} سنة</p> : null}
                {surpriseUrl ? <p className="rise-in mt-5 rounded-full border-2 border-ink bg-lime px-4 py-2 text-center text-sm font-bold">🎁 وفي مفاجأة كمان!</p> : null}
                <div className="mt-8 flex items-center justify-between border-t-2 border-dashed border-ink pt-4">
                  <span className="font-display text-xl">فرحة ديجيتال</span>
                  <span className="text-sm font-bold">من {senderName || "اسمك"} ♥</span>
                </div>
              </div>
            </div>
          </div>
          <p className="mt-4 text-center text-xs font-bold text-muted">دوس على أي تأثير عشان تشوفه في المعاينة.</p>
        </div>
      </div>
    </div>
  );
}
