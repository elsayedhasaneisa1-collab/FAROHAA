"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Eye, Sparkles } from "lucide-react";
import { TemplateRuntime } from "@/components/templates/registry";
import { Chip } from "@/components/ui";
import { defaultConfig, TEMPLATES, type GiftTemplate } from "@/lib/templates";

const SAMPLE_MESSAGES: Record<string, string> = {
  eid: "كل سنة وإنت طيب، يا أحلى حد بيخلّي العيد له طعم تاني. أتمنى أيامك تبقى فرحة ولمة وحاجات حلوة شبه قلبك.",
  graduation: "فخور بكل خطوة عملتها وبكل مرة كملت فيها رغم التعب. النهارده لحظتك، واللي جاي أجمل بإذن الله.",
  christmas: "كل سنة وأنت بألف خير! أتمنى لك عيداً مليئاً بالفرح والدفء وبداية سنة جديدة جميلة.",
  soft: "كل ذكرى حلوة في حياتي بتبدأ بوجودك. حبيت أعمل لك لحظة صغيرة تفتكر قد إيه أنت غالي.",
};

function createHref(templateId: GiftTemplate["id"]): string {
  const destination = `/dashboard/new?template=${encodeURIComponent(templateId)}`;
  return `/signup?next=${encodeURIComponent(destination)}`;
}

export function TemplateShowcase({ templates }: { templates: GiftTemplate[] }) {
  const catalog = templates.length > 0 ? templates : TEMPLATES;
  const [selectedId, setSelectedId] = useState<GiftTemplate["id"]>(catalog[0].id);
  const selected = catalog.find((item) => item.id === selectedId) ?? catalog[0];
  const config = useMemo(() => defaultConfig(selected.id), [selected.id]);
  const sampleMessage = SAMPLE_MESSAGES[selected.id] ?? "وجودك بيخلّي كل مناسبة أحلى. دي لحظة صغيرة معمولة لك من القلب.";

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-5 lg:pb-28 lg:pt-16">
      <header className="mx-auto max-w-3xl text-center">
        <Chip tone="lime"><Eye className="size-4" /> معاينة تفاعلية · من غير حساب</Chip>
        <h1 className="mt-5 font-display text-[clamp(2.5rem,6vw,4.8rem)] leading-[1.08]">شوف الهدية قبل ما تعملها.</h1>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-8 text-ink-soft sm:text-lg">
          اختار قالب، افتح المشاهد وجربها بنفسك. لما تلاقي التجربة اللي شبهك، هتدخل الاستوديو على نفس القالب مباشرة.
        </p>
      </header>

      <div className="mt-9 grid min-w-0 gap-6 xl:grid-cols-[350px_minmax(0,1fr)] xl:items-start">
        <aside className="min-w-0">
          <div className="card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-display text-2xl">اختار هويتك</p>
                <p className="mt-1 text-sm font-semibold text-ink-soft">{catalog.length} تجارب مجانية</p>
              </div>
              <span className="grid size-11 place-items-center rounded-2xl border-2 border-ink bg-lime shadow-hard-sm"><Sparkles className="size-5" /></span>
            </div>

            <div role="group" aria-label="اختر قالباً للمعاينة" className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-1">
              {catalog.map((item) => {
                const active = item.id === selected.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedId(item.id)}
                    className={`flex min-h-[82px] min-w-0 items-center gap-3 rounded-2xl border-2 border-ink p-3 text-start transition duration-200 ${active ? "-translate-y-0.5 shadow-hard-sm" : "bg-white hover:-translate-y-0.5 hover:shadow-hard-sm"}`}
                    style={active ? { background: item.pageBg } : undefined}
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl border-2 border-ink bg-white text-2xl">{item.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-display text-base leading-tight sm:text-lg">{item.name}</span>
                      <span className="mt-1 block line-clamp-2 text-[11px] font-semibold leading-4 text-ink-soft">{item.tagline}</span>
                    </span>
                    {active ? <Check className="size-4 shrink-0" /> : null}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 rounded-2xl border-2 border-ink bg-paper p-4">
              <p className="font-bold">القالب اللي اخترته</p>
              <p className="mt-1 text-sm leading-6 text-ink-soft">{selected.description}</p>
              <Link href={createHref(selected.id)} className="btn btn-flame mt-4 w-full">
                ابدأ بهذا القالب مجاناً <ArrowLeft className="size-4" />
              </Link>
              <p className="mt-2 text-center text-xs font-bold text-muted">اختيارك هيفضل محفوظ بعد التسجيل.</p>
            </div>
          </div>
        </aside>

        <section className="min-w-0" aria-label={`معاينة قالب ${selected.name}`}>
          <div className="card min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink bg-paper-2 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-display text-xl sm:text-2xl"><span className="text-2xl">{selected.emoji}</span>{selected.name}</p>
                <p className="mt-1 text-sm font-semibold text-ink-soft">{selected.tagline}</p>
              </div>
              <Chip tone="peach"><span className="size-2 rounded-full bg-flame" /> نفس تجربة المستلم</Chip>
            </div>
            <div className="min-w-0 bg-paper p-3 sm:p-5">
              <TemplateRuntime
                id={selected.id}
                config={config}
                recipient="مريم"
                sender="أحمد"
                message={sampleMessage}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2" aria-label="مميزات القالب">
            {selected.features.map((feature) => (
              <span key={feature} className="chip bg-white"><Sparkles className="size-3.5 text-flame" />{feature}</span>
            ))}
          </div>
          <p className="mt-4 text-center text-sm font-semibold leading-7 text-muted">
            دي عينة للتجربة فقط. بعد ما تبدأ، هتضيف أسماءكم ورسالتك وصورك قبل النشر.
          </p>
        </section>
      </div>
    </main>
  );
}
