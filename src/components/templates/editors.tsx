"use client";

import type { Dispatch, SetStateAction } from "react";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { UploadImage, type UploadPurpose } from "./shared";
import { uid, type GiftConfig, type TemplatePhoto } from "@/lib/templates";

type SetConfig = Dispatch<SetStateAction<GiftConfig>>;

function Label({ children }: { children: React.ReactNode }) {
  return <p className="label mt-4">{children}</p>;
}

function MediaField({
  value,
  onChange,
  purpose = "customization_photo",
  label = "ارفع صورة",
}: {
  value?: string;
  onChange: (url: string) => void;
  purpose?: UploadPurpose;
  label?: string;
}) {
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
        <UploadImage compact purpose={purpose} label={value ? "غيّر الصورة" : label} onUploaded={onChange} />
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
        <button
          type="button"
          aria-label="احذف الصورة"
          onClick={() => onChange("")}
          className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-white transition hover:bg-flame"
        >
          <Trash2 className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

function PhotoListEditor({ photos, onChange }: { photos: TemplatePhoto[]; onChange: (photos: TemplatePhoto[]) => void }) {
  const list = photos ?? [];

  function patch(id: string, patch: Partial<TemplatePhoto>) {
    onChange(list.map((photo) => (photo.id === id ? { ...photo, ...patch } : photo)));
  }

  function remove(id: string) {
    onChange(list.filter((photo) => photo.id !== id));
  }

  return (
    <div className="mt-2 space-y-3">
      {list.map((photo) => (
        <div key={photo.id} className="rounded-2xl border-2 border-ink/70 bg-paper/60 p-3">
          <div className="flex items-center gap-3">
            <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-ink bg-white">
              {photo.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo.url} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <ImagePlus className="size-5 text-muted" />
              )}
            </div>
            <input
              className="field py-2 text-sm"
              placeholder="وصف الصورة (اختياري)"
              value={photo.caption ?? ""}
              onChange={(e) => patch(photo.id, { caption: e.target.value })}
            />
            <button
              type="button"
              aria-label="احذف"
              onClick={() => remove(photo.id)}
              className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-white transition hover:bg-flame"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
          <div className="mt-2">
            <MediaField purpose="gift_photo" value={photo.url} onChange={(url) => patch(photo.id, { url })} />
          </div>
        </div>
      ))}

      <div className="flex flex-wrap gap-2">
        <UploadImage
          purpose="gift_photo"
          label="أضف صورة بالرفع"
          onUploaded={(url) => onChange([...list, { id: uid("p"), url, caption: "" }])}
        />
        <button
          type="button"
          onClick={() => onChange([...list, { id: uid("p"), url: "", caption: "" }])}
          className="btn btn-white btn-sm"
        >
          <Plus className="size-4" /> صورة برابط
        </button>
      </div>
    </div>
  );
}

export function TemplateEditor({ id: _id, config, setConfig }: { id: string; config: GiftConfig; setConfig: SetConfig }) {
  const set = (patch: Partial<GiftConfig>) => setConfig((current) => ({ ...current, ...patch }));

  return (
    <div className="rise-in rounded-3xl border-2 border-dashed border-ink/50 bg-paper/50 p-4">
      <p className="font-display text-xl">🎄 تخصيص تجربة Christmas Magic</p>

      <Label>عنوان رسالة سانتا</Label>
      <input
        className="field mt-2 py-2"
        value={config.letterTitle ?? ""}
        onChange={(e) => set({ letterTitle: e.target.value })}
        placeholder="رسالة سانتا 🎅"
        maxLength={80}
      />

      <Label>توقيع الرسالة (اختياري — وإلا يُستخدم اسم المرسل)</Label>
      <input
        className="field mt-2 py-2"
        value={config.signature ?? ""}
        onChange={(e) => set({ signature: e.target.value })}
        placeholder="Santa Claus"
        maxLength={80}
      />

      <Label>الصورة الرئيسية داخل صندوق المفاجأة (اختياري)</Label>
      <MediaField value={config.photoUrl} onChange={(photoUrl) => set({ photoUrl })} purpose="customization_photo" label="ارفع صورة المستلم" />

      <Label>معرض صور الكريسماس (اختياري — تظهر كمصغرات داخل الصندوق)</Label>
      <PhotoListEditor photos={config.photos ?? []} onChange={(photos) => set({ photos })} />

      <Label>رسالة الهدية الخاصة داخل الصندوق</Label>
      <textarea
        className="field mt-2 min-h-24 py-2 text-sm leading-7"
        value={config.giftMessage ?? ""}
        onChange={(e) => set({ giftMessage: e.target.value })}
        placeholder="مثلاً: هدية صغيرة من القلب لشخص غالي..."
        maxLength={400}
      />

      <Label>أمنية السنة الجديدة في المشهد الختامي</Label>
      <textarea
        className="field mt-2 min-h-24 py-2 text-sm leading-7"
        value={config.newYearWish ?? ""}
        onChange={(e) => set({ newYearWish: e.target.value })}
        placeholder="مثلاً: سنة جديدة مليانة فرح وصحة ونجاح..."
        maxLength={500}
      />
    </div>
  );
}
