"use client";

import type { Dispatch, SetStateAction } from "react";
import { ImagePlus, ListChecks, Plus, RotateCcw, Trash2 } from "lucide-react";
import { UploadImage, type UploadPurpose } from "./shared";
import { DEFAULT_QUIZ, uid, type GiftConfig, type MemoryItem, type QuizQuestion, type TemplatePhoto } from "@/lib/templates";

type SetConfig = Dispatch<SetStateAction<GiftConfig>>;

function Label({ children }: { children: React.ReactNode }) {
  return <p className="label mt-4">{children}</p>;
}

function MediaField({ value, onChange, purpose = "customization_photo" }: { value?: string; onChange: (url: string) => void; purpose?: UploadPurpose }) {
  return (
    <div className="mt-2 flex items-center gap-3">
      <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-ink bg-paper-2">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        ) : (
          <ImagePlus className="size-6 text-muted" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <UploadImage compact purpose={purpose} label={value ? "غيّر الصورة" : "ارفع صورة"} onUploaded={onChange} />
        <input
          type="url"
          dir="ltr"
          className="field py-2 text-xs"
          placeholder="أو الصق رابط صورة https://..."
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {value ? (
        <button type="button" aria-label="احذف الصورة" onClick={() => onChange("")} className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-white transition hover:bg-flame">
          <Trash2 className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

function PhotoListEditor({ photos, onChange, maxPhotos = 12 }: { photos: TemplatePhoto[]; onChange: (photos: TemplatePhoto[]) => void; maxPhotos?: number }) {
  const list = photos ?? [];
  function patch(id: string, patch: Partial<TemplatePhoto>) {
    onChange(list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }
  function remove(id: string) {
    onChange(list.filter((p) => p.id !== id));
  }
  return (
    <div className="mt-2 space-y-3">
      {list.map((photo) => (
        <div key={photo.id} className="rounded-2xl border-2 border-ink/70 bg-paper/60 p-3">
          <div className="flex items-center gap-3">
            <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-ink bg-white">
              {photo.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo.url} alt="" className="h-full w-full object-cover" />
              ) : (
                <ImagePlus className="size-5 text-muted" />
              )}
            </div>
            <input className="field py-2 text-sm" placeholder="وصف الصورة (اختياري)" value={photo.caption ?? ""} onChange={(e) => patch(photo.id, { caption: e.target.value })} />
            <button type="button" aria-label="احذف" onClick={() => remove(photo.id)} className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-white transition hover:bg-flame">
              <Trash2 className="size-4" />
            </button>
          </div>
          <div className="mt-2">
            <MediaField purpose="gift_photo" value={photo.url} onChange={(url) => patch(photo.id, { url })} />
          </div>
        </div>
      ))}
      {list.length < maxPhotos ? <div className="flex flex-wrap gap-2">
        <UploadImage
          purpose="gift_photo"
          label="أضف صورة بالرفع"
          onUploaded={(url) => onChange([...list, { id: uid("p"), url, caption: "" }])}
        />
        <button type="button" onClick={() => onChange([...list, { id: uid("p"), url: "", caption: "" }])} className="btn btn-white btn-sm">
          <Plus className="size-4" /> صورة برابط
        </button>
      </div> : <p className="text-xs font-bold text-muted">أضفت كل الصور المتاحة. يمكنك تغيير صورة أو حذفها.</p>}
    </div>
  );
}

function MemoriesEditor({ items, onChange }: { items: MemoryItem[]; onChange: (items: MemoryItem[]) => void }) {
  const list = items ?? [];
  function patch(id: string, p: Partial<MemoryItem>) {
    onChange(list.map((m) => (m.id === id ? { ...m, ...p } : m)));
  }
  function remove(id: string) {
    onChange(list.filter((m) => m.id !== id));
  }
  return (
    <div className="mt-2 space-y-3">
      {list.map((m, i) => (
        <div key={m.id} className="rounded-2xl border-2 border-ink/70 bg-paper/60 p-4">
          <div className="flex items-center justify-between">
            <span className="chip bg-white">محطة {i + 1}</span>
            <button type="button" aria-label="احذف المحطة" onClick={() => remove(m.id)} className="grid size-9 place-items-center rounded-full border-2 border-ink bg-white transition hover:bg-flame">
              <Trash2 className="size-4" />
            </button>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input className="field py-2 text-sm" placeholder="التاريخ (مثلاً: صيف 2024)" value={m.date} onChange={(e) => patch(m.id, { date: e.target.value })} />
            <input className="field py-2 text-sm" placeholder="العنوان" value={m.title} onChange={(e) => patch(m.id, { title: e.target.value })} />
          </div>
          <textarea className="field mt-2 min-h-20 py-2 text-sm leading-7" placeholder="وصف الذكرى" value={m.description} onChange={(e) => patch(m.id, { description: e.target.value })} />
          <MediaField purpose="memory_photo" value={m.photo} onChange={(url) => patch(m.id, { photo: url })} />
        </div>
      ))}
      <button type="button" onClick={() => onChange([...list, { id: uid("m"), date: "", title: "", description: "", photo: "" }])} className="btn btn-white btn-sm">
        <Plus className="size-4" /> أضف محطة ذكرى
      </button>
    </div>
  );
}

function QuizEditor({ questions, onChange }: { questions: QuizQuestion[]; onChange: (q: QuizQuestion[]) => void }) {
  const list = questions && questions.length ? questions : DEFAULT_QUIZ;
  function patch(id: string, p: Partial<QuizQuestion>) {
    onChange(list.map((q) => (q.id === id ? { ...q, ...p } : q)));
  }
  function patchOption(id: string, oi: number, value: string) {
    const q = list.find((x) => x.id === id);
    if (!q) return;
    const options = [...q.options];
    options[oi] = value;
    patch(id, { options });
  }
  return (
    <div className="mt-2 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-ink-soft"><ListChecks className="size-4" /> 10 أسئلة — عدّل السؤال والإجابات وحدّد الصح</p>
        <button type="button" onClick={() => onChange(DEFAULT_QUIZ.map((q) => ({ ...q, options: [...q.options] })))} className="btn btn-white btn-sm shrink-0">
          <RotateCcw className="size-4" /> الافتراضي
        </button>
      </div>
      {list.map((q, qi) => (
        <div key={q.id} className="rounded-2xl border-2 border-ink/70 bg-paper/60 p-4">
          <div className="flex items-center gap-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-ink bg-lime font-display text-sm">{qi + 1}</span>
            <input className="field py-2 text-sm font-bold" value={q.q} onChange={(e) => patch(q.id, { q: e.target.value })} />
          </div>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {q.options.map((opt, oi) => (
              <div key={oi} className="flex items-center gap-2">
                <button
                  type="button"
                  title="حدّد الإجابة الصحيحة"
                  aria-label={`الإجابة الصحيحة هي الخيار ${oi + 1}`}
                  onClick={() => patch(q.id, { answer: oi })}
                  className={`grid size-8 shrink-0 place-items-center rounded-full border-2 border-ink text-xs font-black transition ${q.answer === oi ? "bg-lime shadow-hard-sm" : "bg-white hover:bg-paper-2"}`}
                >
                  {q.answer === oi ? "✓" : ["أ", "ب", "ج", "د"][oi]}
                </button>
                <input className="field py-2 text-sm" value={opt} onChange={(e) => patchOption(q.id, oi, e.target.value)} />
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="text-xs font-bold text-muted">علامة ✓ الخضراء تحدد الإجابة الصحيحة اللي نتيجة صاحبك بتتحسب عليها.</p>
    </div>
  );
}

export function TemplateEditor({ id, config, setConfig }: { id: string; config: GiftConfig; setConfig: SetConfig }) {
  const set = (patch: Partial<GiftConfig>) => setConfig((c) => ({ ...c, ...patch }));

  if (id === "christmas") {
    return (
      <div className="rise-in rounded-3xl border-2 border-dashed border-ink/50 bg-paper/50 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-2xl">سحر الكريسماس 🎄</p>
          <span className="chip bg-lime">مجاني بالكامل</span>
        </div>
        <p className="mt-2 text-xs leading-6 text-ink-soft">أربع لحظات في ليلة واحدة: الشجرة، رسالة سانتا، صندوق الهدية، وأمنية السنة الجديدة.</p>

        <label htmlFor="christmas-message" className="label mt-5">رسالة الكريسماس — داخل ظرف سانتا</label>
        <textarea id="christmas-message" className="field min-h-32 resize-y leading-8" value={config.christmasMessage ?? ""} maxLength={900} onChange={(e) => set({ christmasMessage: e.target.value })} placeholder="عزيزي… وصلتني رسالة من شخص بيحبك وطلب مني أخبّيلك مفاجأة الليلة…" />
        <p className="mt-1 text-end text-[11px] font-semibold text-muted">{(config.christmasMessage ?? "").length}/900</p>
        <p className="mt-1 text-xs leading-6 text-muted">تُكشف تدريجياً بعد فتح الظرف. التوقيع هو اسم المرسل بالأعلى.</p>

        <p className="label mt-5">صورة المستلم أو صورة الهدية (اختياري)</p>
        <MediaField purpose="gift_photo" value={config.photoUrl} onChange={(url) => set({ photoUrl: url })} />
        <p className="mt-2 text-xs leading-6 text-muted">ستظهر كصورة مطبوعة بعد فتح الصندوق، ولن تُكشف قبل فتح الهدية.</p>

        <details className="mt-4 rounded-2xl border-2 border-ink/30 bg-white/70 p-3">
          <summary className="cursor-pointer text-sm font-bold">صور إضافية داخل المفاجأة · حتى 3 صور</summary>
          <PhotoListEditor maxPhotos={3} photos={config.photos ?? []} onChange={(photos) => set({ photos: photos.slice(0, 3) })} />
        </details>

        <label htmlFor="christmas-wish" className="label mt-5">أمنية السنة الجديدة</label>
        <textarea id="christmas-wish" className="field min-h-24 resize-y leading-8" value={config.newYearWish ?? ""} maxLength={400} onChange={(e) => set({ newYearWish: e.target.value })} placeholder="يا رب السنة الجديدة تكون أخفّ على قلبك، وأقرب لأحلامك…" />
        <p className="mt-1 text-xs leading-6 text-muted">تظهر في المشهد الأخير عندما يلمس المستلم النجمة المضيئة.</p>

        <label htmlFor="christmas-closing" className="label mt-5">كلمة ختامية قصيرة (اختياري)</label>
        <input id="christmas-closing" className="field" value={config.closing ?? ""} maxLength={180} onChange={(e) => set({ closing: e.target.value })} placeholder="كل كريسماس وإنت بخير. الحلو لسه جاي ♥" />
      </div>
    );
  }

  if (id === "birthday") {
    return (
      <div className="rise-in rounded-3xl border-2 border-dashed border-ink/50 bg-paper/50 p-4">
        <p className="font-display text-xl">تخصيص مفاجأة عيد الميلاد</p>
        <Label>العمر (اختياري)</Label>
        <input type="number" min={1} max={120} className="field mt-2 py-2" value={config.age ?? ""} onChange={(e) => set({ age: e.target.value ? Number(e.target.value) : undefined })} placeholder="مثلاً 25" />
        <Label>معرض الصور (تظهر متحركة في المشهد الثاني)</Label>
        <PhotoListEditor photos={config.photos ?? []} onChange={(photos) => set({ photos })} />
        <Label>نص التهنئة في مشهد التهنئة (اختياري — وإلا تُستخدم الرسالة الأساسية)</Label>
        <textarea className="field mt-2 min-h-24 py-2 text-sm leading-7" value={config.greeting ?? ""} onChange={(e) => set({ greeting: e.target.value })} placeholder="كل سنة وأنت طيب..." />
        <Label>المفاجأة الأخيرة (نص يظهر بعد إطفاء الشموع)</Label>
        <textarea className="field mt-2 min-h-20 py-2 text-sm leading-7" value={config.finalSurprise ?? ""} onChange={(e) => set({ finalSurprise: e.target.value })} placeholder="أمنية أو وعد أو تفاصيل هديتك..." />
      </div>
    );
  }

  if (id === "letter") {
    return (
      <div className="rise-in rounded-3xl border-2 border-dashed border-ink/50 bg-paper/50 p-4">
        <p className="font-display text-xl">تخصيص رسالة إليك</p>
        <Label>عنوان الرسالة على الظرف/الورقة</Label>
        <input className="field mt-2 py-2" value={config.letterTitle ?? ""} onChange={(e) => set({ letterTitle: e.target.value })} placeholder="رسالة إليك" />
        <Label>التوقيع</Label>
        <input className="field mt-2 py-2" value={config.signature ?? ""} onChange={(e) => set({ signature: e.target.value })} placeholder="اسمك أو لقبك" />
        <Label>صورة داخل الرسالة (اختياري)</Label>
        <MediaField value={config.photoUrl} onChange={(url) => set({ photoUrl: url })} />
        <p className="mt-3 text-xs font-bold text-muted">نص الرسالة هو «الرسالة الأساسية» في الخطوة الجاية، وبيتكشف تدريجيًا داخل الورقة.</p>
      </div>
    );
  }

  if (id === "memories") {
    return (
      <div className="rise-in rounded-3xl border-2 border-dashed border-ink/50 bg-paper/50 p-4">
        <p className="font-display text-xl">تخصيص ذكرياتنا</p>
        <Label>محطات الذكريات (التاريخ + العنوان + الوصف + صورة)</Label>
        <MemoriesEditor items={config.memories ?? []} onChange={(memories) => set({ memories })} />
        <Label>الرسالة الختامية (اختياري — وإلا الرسالة الأساسية)</Label>
        <textarea className="field mt-2 min-h-20 py-2 text-sm leading-7" value={config.closing ?? ""} onChange={(e) => set({ closing: e.target.value })} placeholder="رسالة في المشهد الأخير..." />
      </div>
    );
  }

  if (id === "challenge") {
    return (
      <div className="rise-in rounded-3xl border-2 border-dashed border-ink/50 bg-paper/50 p-4">
        <p className="font-display text-xl">تخصيص تحدي أعز صديق</p>
        <QuizEditor questions={config.questions ?? DEFAULT_QUIZ} onChange={(questions) => set({ questions })} />
        <Label>رسالة شاشة النتائج (اختياري — وإلا الرسالة الأساسية)</Label>
        <textarea className="field mt-2 min-h-20 py-2 text-sm leading-7" value={config.closing ?? ""} onChange={(e) => set({ closing: e.target.value })} placeholder="كلمة لصاحبك بعد النتيجة..." />
      </div>
    );
  }

  // surprise / open your gift
  return (
    <div className="rise-in rounded-3xl border-2 border-dashed border-ink/50 bg-paper/50 p-4">
      <p className="font-display text-xl">تخصيص افتح هديتك</p>
      <Label>صورة تظهر بعد فتح الصندوق (اختياري)</Label>
      <MediaField value={config.photoUrl} onChange={(url) => set({ photoUrl: url })} />
      <Label>مفاجأة إضافية (نص يظهر بزر بعد الفتح)</Label>
      <textarea className="field mt-2 min-h-20 py-2 text-sm leading-7" value={config.extraSurprise ?? ""} onChange={(e) => set({ extraSurprise: e.target.value })} placeholder="مثلاً: فيه كمان دعوة عشاء يوم الجمعة 🎉" />
      <p className="mt-3 text-xs font-bold text-muted">الرسالة الأساسية هي نص الهدية اللي بيظهر مع الصورة، وحقل «رابط المفاجأة» بالأسفل يضيف زر رابط خارجي.</p>
    </div>
  );
}
