"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, CalendarClock, Check, Expand, ExternalLink, Link2, Share2, Sparkles, WandSparkles, X } from "lucide-react";
import { createGiftAction, updateGiftAction } from "@/app/gift-actions";
import { CopyButton } from "@/components/copy-button";
import { Burst } from "@/components/motion";
import { InstallButton } from "@/components/pwa";
import { SchedulePicker } from "@/components/schedule-picker";
import { Chip } from "@/components/ui";
import { TemplateEditor } from "@/components/templates/editors";
import { TemplateRuntime } from "@/components/templates/registry";
import { playSound } from "@/lib/sound";
import { useGiftDraft } from "@/lib/use-gift-draft";
import { GIFT_EFFECTS, MESSAGE_IDEAS, OCCASIONS } from "@/lib/gifts";
import { TEMPLATES, defaultConfig, getTemplate, type GiftConfig, type GiftTemplate } from "@/lib/templates";

const dateFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });
const PREVIEW_FALLBACK = "دي رسالة تجريبية من فرحة ديجيتال — اكتب رسالتك في الاستوديو وهتظهر مكانها في تجربة الهدية.";

const MESSAGE_META: Record<string, { label: string; placeholder: string }> = {
  christmas: { label: "رسالة الهدية — بعد فتح الصندوق *", placeholder: "حبيت أخبّيلك الفرحة دي تحت الشجرة. كل كريسماس وإنت أحلى حاجة في أيامي…" },
  birthday: { label: "نص التهنئة الأساسي *", placeholder: "كل سنة وأنت طيب... (يظهر داخل تجربة عيد الميلاد)" },
  letter: { label: "نص الرسالة *", placeholder: "اكتب رسالتك وهتتكشف تدريجيًا جوه الظرف..." },
  memories: { label: "الرسالة الختامية *", placeholder: "كلمة في نهاية رحلة الذكريات..." },
  challenge: { label: "رسالة شاشة النتائج *", placeholder: "كلمة لصاحبك تظهر بعد نتيجة التحدي..." },
  surprise: { label: "رسالة الهدية *", placeholder: "اكتب الرسالة اللي تظهر مع الصورة بعد فتح الصندوق..." },
};

function StepTitle({ n, tone, children }: { n: number; tone: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`grid size-8 place-items-center rounded-full border-2 border-ink font-display text-lg ${tone}`}>{n}</span>
      <h2 className="font-display text-2xl">{children}</h2>
    </div>
  );
}

export type EditableGift = {
  id: string;
  token: string;
  template: string;
  config: GiftConfig;
  recipientName: string;
  senderName: string;
  occasion: string;
  message: string;
  surpriseUrl: string;
  effect: string;
  unlockAt: string;
};

export function GiftBuilder({
  userId,
  sender,
  origin,
  templates,
  initialGift,
}: {
  userId: string;
  sender: string;
  origin: string;
  templates?: GiftTemplate[];
  initialGift?: EditableGift;
}) {
  const router = useRouter();
  const availableCatalog = templates && templates.length > 0 ? templates : TEMPLATES;
  const catalog = initialGift && !availableCatalog.some((item) => item.id === initialGift.template)
    ? [...availableCatalog, getTemplate(initialGift.template)]
    : availableCatalog;
  const startTemplate =
    (initialGift ? catalog.find((t) => t.id === initialGift.template) : undefined) ?? catalog[0];
  const [templateId, setTemplateId] = useState<GiftTemplate["id"]>(startTemplate.id);
  const template = catalog.find((t) => t.id === templateId) ?? catalog[0];

  const [config, setConfig] = useState<GiftConfig>(() =>
    initialGift ? { ...defaultConfig(startTemplate.id), ...initialGift.config } : defaultConfig(startTemplate.id),
  );
  const [recipientName, setRecipientName] = useState(initialGift?.recipientName ?? "");
  const [senderName, setSenderName] = useState(initialGift?.senderName ?? sender);
  const [occasion, setOccasion] = useState<string>(initialGift?.occasion ?? template.occasion);
  const [message, setMessage] = useState(initialGift?.message ?? "");
  const [surpriseUrl, setSurpriseUrl] = useState(initialGift?.surpriseUrl ?? "");
  const [effect, setEffect] = useState<string>(initialGift?.effect ?? template.effect);
  const [scheduled, setScheduled] = useState(Boolean(initialGift?.unlockAt));
  const [unlockAt, setUnlockAt] = useState(initialGift?.unlockAt ?? "");
  const [ideaIndex, setIdeaIndex] = useState(0);
  const [previewFire, setPreviewFire] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const draft = useGiftDraft(userId, {
    templateId, config, recipientName, senderName, occasion, message, surpriseUrl,
    effect, scheduled, unlockAt,
  }, !initialGift && !created, Boolean(recipientName.trim() || message.trim() || config.christmasMessage?.trim() || config.newYearWish?.trim() || config.photoUrl || config.photos?.length));

  function restoreDraft() {
    const data = draft.restore();
    if (!data) return;
    setTemplateId(data.templateId); setConfig(data.config); setRecipientName(data.recipientName);
    setSenderName(data.senderName); setOccasion(data.occasion); setMessage(data.message);
    setSurpriseUrl(data.surpriseUrl); setEffect(data.effect); setScheduled(data.scheduled);
    setUnlockAt(data.unlockAt);
    playSound("success");
  }

  const shareUrl = created ? `${origin}/g/${created}` : "";
  const progress = [recipientName.trim().length >= 2, senderName.trim().length >= 2, message.trim().length >= 10].filter(Boolean).length;
  const unlockLabel = unlockAt ? dateFormat.format(new Date(unlockAt)) : "";
  const messageMeta = MESSAGE_META[templateId] ?? MESSAGE_META.birthday;

  function selectTemplate(id: GiftTemplate["id"]) {
    const next = catalog.find((t) => t.id === id) ?? catalog[0];
    setTemplateId(id);
    setOccasion(next.occasion);
    setEffect(next.effect);
    setConfig(defaultConfig(id));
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
    setConfig(defaultConfig(templateId));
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
    const payload = {
      template: templateId,
      config,
      recipientName,
      senderName,
      occasion,
      message,
      surpriseUrl,
      effect,
      unlockAt: scheduled ? unlockAt : "",
    };
    startTransition(async () => {
      const result = initialGift
        ? await updateGiftAction(initialGift.id, { ...payload, status: "published" })
        : await createGiftAction(payload);
      if (!result.ok) {
        fail(result.error);
        return;
      }
      draft.clear();
      setCreated(result.token ?? null);
      playSound("success");
      router.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const runtimePreview = (
    <TemplateRuntime
      id={templateId}
      config={config}
      recipient={recipientName}
      sender={senderName}
      message={message.trim().length >= 10 ? message : PREVIEW_FALLBACK}
      extraUrl={surpriseUrl || undefined}
    />
  );

  if (created) {
    return (
      <div className="relative mx-auto max-w-2xl py-8 text-center">
        <Burst fire={1} effect={effect} fixed count={56} />
        <div className="rise-in mx-auto grid size-28 place-items-center rounded-[2rem] border-2 border-ink text-7xl shadow-hard-lg" style={{ background: template.pageBg }}>
          <span className="animate-wiggle">{template.emoji}</span>
        </div>
        <Chip tone="peach" className="rise-in mt-9">{template.name} جاهزة ✓</Chip>
        <h1 className="rise-in mt-5 font-display text-[clamp(2.6rem,6vw,4.4rem)] leading-tight">هديتك جاهزة تفرّح حد!</h1>
        <p className="rise-in mx-auto mt-3 max-w-lg text-lg leading-8 text-ink-soft">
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
            <a href={`https://wa.me/?text=${encodeURIComponent(`في هدية ${template.name} مخصوصة ليك! افتحها هنا: ${shareUrl}`)}`} target="_blank" rel="noreferrer" data-sound="send" className="btn btn-lime btn-sm">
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
        <Chip tone="peach"><Sparkles className="size-3.5" /> استوديو الهدايا · Christmas Magic 🎄</Chip>
        <h1 className="mt-4 font-display text-[clamp(2.5rem,5vw,4rem)] leading-tight">اصنع ليلة كريسماس سحرية.</h1>
        <p className="mt-2 text-lg text-ink-soft">رسالة سانتا، صورك، مفاجأة تحت الشجرة، وأمنية للسنة الجديدة. كل التفاصيل على ذوقك، مجاناً.</p>
      </header>

      {draft.candidate ? (
        <div className="card flex flex-wrap items-center justify-between gap-4 bg-lime p-5" role="status">
          <div><p className="font-display text-2xl">فرحتك لسه محفوظة ♥</p><p className="text-sm leading-7 text-ink-soft">لقينا مسودة على الجهاز ده لنفس حسابك. تحب تكمّلها؟</p></div>
          <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-ink btn-sm" onClick={restoreDraft}>كمّل المسودة</button><button type="button" className="btn btn-white btn-sm" onClick={draft.clear}>ابدأ من جديد</button></div>
        </div>
      ) : null}
      {/* Template gallery */}
      <section>
        <div className={catalog.length === 1 ? "grid grid-cols-1 gap-3" : "grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"}>
          {catalog.map((item) => {
            const selected = item.id === templateId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTemplate(item.id)}
                aria-pressed={selected}
                className={`group relative flex min-h-[172px] min-w-0 flex-col overflow-hidden rounded-3xl border-2 border-ink p-3.5 text-start transition duration-200 sm:p-4 ${
                  selected ? "-translate-y-1 shadow-hard" : "bg-white hover:-translate-y-1 hover:shadow-hard-sm"
                }`}
                style={selected ? { background: item.pageBg } : undefined}
              >
                <div className="flex w-full items-start justify-between">
                  <span className="grid size-12 place-items-center rounded-2xl border-2 border-ink bg-white text-3xl shadow-hard-sm transition group-hover:scale-110">{item.emoji}</span>
                  {selected ? (
                    <span className="grid size-7 place-items-center rounded-full border-2 border-ink bg-ink text-paper"><Check className="size-4" /></span>
                  ) : null}
                </div>
                <p className="mt-3 font-display text-2xl leading-tight">{item.name}</p>
                <p className="mt-1 text-[11px] font-bold leading-5 text-ink-soft">{item.tagline}</p>
              </button>
            );
          })}
        </div>
        <div key={templateId} className="rise-in mt-4 flex flex-wrap gap-2">
          {template.features.map((feature) => (
            <span key={feature} className="chip bg-white"><Sparkles className="size-3.5 text-flame" />{feature}</span>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_430px]">
        <form onSubmit={submit} className="card min-w-0 space-y-7 p-5 sm:p-8">
          <div>
            <div className="flex items-center justify-between text-sm font-bold">
              <span>جاهزية الهدية</span>
              {!initialGift ? <span className="text-[11px] font-medium text-muted" role="status">{draft.unavailable ? "الحفظ على الجهاز غير متاح" : draft.saved ? "محفوظة على جهازك ✓" : "حفظ تلقائي على الجهاز"}</span> : null}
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

            <div className="mt-4">
              <TemplateEditor id={templateId} config={config} setConfig={setConfig} />
            </div>
          </div>

          <div className="border-t-2 border-dashed border-ink pt-6">
            <StepTitle n={2} tone="bg-peach">الكلام اللي من قلبك</StepTitle>
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between gap-3">
                <label htmlFor="message" className="label mb-0">{messageMeta.label}</label>
                <button type="button" data-sound="pop" onClick={inspire} className="btn btn-lilac btn-sm"><WandSparkles className="size-4" /> ألهمني</button>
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
                placeholder={messageMeta.placeholder}
              />
              <p className="mt-1 text-end text-xs font-bold text-muted">{message.length}/600</p>
            </div>
            <div className="mt-4">
              <label htmlFor="surprise" className="label">رابط مفاجأة إضافي (اختياري) <Link2 className="inline size-4" /></label>
              <input id="surprise" type="url" dir="ltr" className="field" value={surpriseUrl} onChange={(e) => setSurpriseUrl(e.target.value)} placeholder="https://... أغنية، فيديو، ألبوم صور" maxLength={1500} />
              <p className="mt-2 text-xs leading-6 text-muted">الرابط بيظهر كزر داخل تجربة القالب بعد الفتح.</p>
            </div>
          </div>

          <div className="border-t-2 border-dashed border-ink pt-6">
            <StepTitle n={3} tone="bg-mint">اللمسة السحرية والميعاد</StepTitle>
            <p className="mt-4 label">تأثير الاحتفال العام</p>
            <div className="grid grid-cols-3 gap-3">
              {GIFT_EFFECTS.map((item) => (
                <button key={item.id} type="button" data-sound="pop" onClick={() => pickEffect(item.id)} aria-pressed={effect === item.id} className={`rounded-2xl border-2 border-ink px-3 py-3 text-sm font-bold transition duration-200 active:scale-95 ${effect === item.id ? "bg-ink text-paper shadow-hard-sm" : "bg-white hover:-translate-y-0.5"}`}>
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
                onClick={() => { setScheduled((s) => !s); if (scheduled) setUnlockAt(""); }}
                className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-ink transition-colors ${scheduled ? "bg-lime" : "bg-white"}`}
              >
                <span className={`absolute top-1/2 size-5 -translate-y-1/2 rounded-full border-2 border-ink bg-ink transition-all duration-300 ${scheduled ? "start-7" : "start-1"}`} />
              </button>
            </div>
            {scheduled ? <div className="rise-in mt-3"><SchedulePicker value={unlockAt} onChange={setUnlockAt} /></div> : null}
          </div>

          {error ? <p role="alert" className="rise-in rounded-2xl border-2 border-ink bg-flame/25 p-3 text-sm font-bold">{error}</p> : null}
          <button disabled={pending} type="submit" data-sound="send" className="btn btn-flame btn-lg w-full">
            {pending ? "بنغلّف الهدية..." : initialGift ? "احفظ تعديلات الهدية" : `اصنع هدية ${template.name} مجاناً`}
            <ArrowLeft className="size-5" />
          </button>
          <p className="text-center text-xs font-bold text-muted">مجانية تماماً · من غير كارت بنكي · جاهزة فوراً</p>
        </form>

        <div className="min-w-0 xl:sticky xl:top-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-bold">
              <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-flame" /> معاينة كاملة وتفاعلية
            </p>
            <button type="button" onClick={() => setPreviewOpen(true)} className="btn btn-white btn-sm shrink-0">
              <Expand className="size-4" /> ملء الشاشة
            </button>
          </div>
          <div className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b-2 border-ink bg-paper-2 px-4 py-3">
              <span className="size-3 shrink-0 rounded-full border border-ink bg-flame" />
              <span className="size-3 shrink-0 rounded-full border border-ink bg-lime" />
              <span className="size-3 shrink-0 rounded-full border border-ink bg-white" />
              <span className="ms-auto min-w-0 truncate text-xs font-bold text-muted">تجربة قالب {template.name}</span>
            </div>
            <div className="relative h-[680px] overflow-x-hidden overflow-y-auto overscroll-contain bg-paper p-3">
              <Burst fire={previewFire} effect={effect} count={18} spread={0.5} />
              {runtimePreview}
            </div>
          </div>
          <p className="mt-3 text-center text-xs font-bold text-muted">المعاينة دي نفس تجربة المستلم — دوس وجرّب كل المشاهد.</p>
        </div>
      </div>

      {previewOpen ? (
        <div className="fixed inset-0 z-[95] overflow-x-hidden overflow-y-auto overscroll-contain bg-ink/60 p-3 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-label="معاينة القالب بملء الشاشة">
          <div className="mx-auto max-w-2xl">
            <div className="mb-3 flex justify-end">
              <button type="button" onClick={() => setPreviewOpen(false)} aria-label="إغلاق المعاينة" className="btn btn-white btn-sm">
                <X className="size-4" /> إغلاق المعاينة
              </button>
            </div>
            <div className="rounded-[2rem] border-2 border-ink bg-paper p-2 shadow-hard-lg sm:p-4">{runtimePreview}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
