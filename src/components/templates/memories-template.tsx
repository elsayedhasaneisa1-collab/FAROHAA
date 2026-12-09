"use client";

import { useState } from "react";
import { Images, RotateCcw, Route } from "lucide-react";
import { Fx, Photo, Scene, SceneDots, TplNav, useFx, type TplProps } from "./shared";
import { DEFAULT_MEMORIES } from "@/lib/templates";

const FALLBACK_ART = ["📷", "🌅", "🏆", "✨", "🧭", "💫"];

export function MemoriesTemplate({ recipient, sender, message, config }: TplProps) {
  const memories = config.memories && config.memories.length ? config.memories : DEFAULT_MEMORIES;
  const [step, setStep] = useState(0); // 0 intro · 1 timeline · 2 album · 3 closing
  const [index, setIndex] = useState(0);
  const fx = useFx("stars");
  const memory = memories[index];

  return (
    <div className="w-full">
      <Fx fire={fx.fire} effect={fx.effect} count={42} />

      {step === 0 ? (
        <Scene className="flex min-h-[560px] flex-col items-center justify-center rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#DCEFFF] via-[#DDF6E7] to-[#F6F1E7] p-7 text-center shadow-hard">
          <span className="floaty grid size-28 place-items-center rounded-[2.2rem] border-4 border-ink bg-white text-7xl shadow-hard" style={{ ["--r" as string]: "5deg" }}>📸</span>
          <p className="chip mt-7 bg-white"><Route className="size-4" /> خط زمني للذكريات</p>
          <h2 className="mt-5 font-display text-[clamp(2.6rem,8vw,4.6rem)] leading-[1.02]">ذكرياتنا يا {recipient || "صاحبي"}</h2>
          <p className="mt-3 max-w-sm text-lg font-bold leading-8 text-ink-soft">من {sender || "حد عزيز"} — رحلة صغيرة في أحلى اللحظات اللي جمعتنا.</p>
          <button type="button" onClick={() => { setStep(1); setIndex(0); }} className="btn btn-flame btn-lg mt-8">ابدأ الرحلة 🗺️</button>
          <div className="mt-8"><SceneDots count={4} index={step} onPick={setStep} /></div>
        </Scene>
      ) : null}

      {step === 1 && memory ? (
        <Scene className="rounded-[2rem] border-2 border-ink bg-white p-5 shadow-hard sm:p-7">
          <div className="mb-4 flex items-center justify-between gap-3">
            <span className="chip bg-[#DCEFFF]">{memory.date || `محطة ${index + 1}`}</span>
            <span className="text-sm font-bold text-muted">{index + 1} / {memories.length}</span>
          </div>

          <div className="relative mx-auto max-w-md">
            <span className="absolute -start-2 top-2 z-10 grid size-9 place-items-center rounded-full border-2 border-ink bg-lime font-display text-lg shadow-hard-sm">{index + 1}</span>
            <Photo
              src={memory.photo}
              alt={memory.title}
              emoji={FALLBACK_ART[index % FALLBACK_ART.length]}
              className="aspect-[16/10] w-full rounded-[1.6rem] border-2 border-ink shadow-hard-sm"
            />
          </div>

          <h3 className="mt-5 text-center font-display text-[clamp(1.9rem,6vw,2.8rem)] leading-tight">{memory.title || "ذكرى حلوة"}</h3>
          <p className="mx-auto mt-3 max-w-md whitespace-pre-wrap break-words text-center text-lg leading-9 text-ink-soft">{memory.description}</p>

          <div className="mt-5"><SceneDots count={memories.length} index={index} onPick={setIndex} /></div>

          <TplNav
            onBack={index === 0 ? () => setStep(0) : () => setIndex((i) => Math.max(0, i - 1))}
            onNext={() => (index === memories.length - 1 ? setStep(2) : setIndex((i) => Math.min(memories.length - 1, i + 1)))}
            backLabel={index === 0 ? "البداية" : "السابق"}
            nextLabel={index === memories.length - 1 ? "ألبوم الصور" : "المحطة الجاية"}
          />
          <div className="mt-4"><SceneDots count={4} index={step} onPick={setStep} /></div>
        </Scene>
      ) : null}

      {step === 2 ? (
        <Scene className="rounded-[2rem] border-2 border-ink bg-[#F4FBF8] p-6 shadow-hard sm:p-8">
          <p className="flex items-center justify-center gap-2 text-center font-display text-3xl"><Images className="size-7" /> ألبوم ذكرياتنا</p>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {memories.map((m, i) => (
              <button key={m.id ?? i} type="button" onClick={() => { setIndex(i); setStep(1); }} className="group overflow-hidden rounded-2xl border-2 border-ink bg-white shadow-hard-sm transition hover:-translate-y-1">
                <Photo src={m.photo} alt={m.title} emoji={FALLBACK_ART[i % FALLBACK_ART.length]} className="aspect-square w-full" imgClassName="transition duration-500 group-hover:scale-110" />
                <p className="truncate px-2 py-2 text-center text-xs font-bold">{m.title || m.date}</p>
              </button>
            ))}
          </div>
          <TplNav onBack={() => setStep(1)} onNext={() => { setStep(3); fx.pop("stars"); }} nextLabel="المشهد الختامي" nextTone="btn-ink" />
          <div className="mt-4"><SceneDots count={4} index={step} onPick={setStep} /></div>
        </Scene>
      ) : null}

      {step === 3 ? (
        <Scene className="flex min-h-[560px] flex-col items-center justify-center rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#123B36] to-[#0F766E] p-7 text-center text-paper shadow-hard">
          <span className="floaty text-8xl" style={{ ["--r" as string]: "-4deg" }}>💫</span>
          <h3 className="mt-7 font-display text-[clamp(2.3rem,8vw,4rem)] leading-tight">ذكرياتنا أحلى كنز</h3>
          <p className="mx-auto mt-5 max-w-md whitespace-pre-wrap break-words text-xl leading-10 text-paper/90">{config.closing || message || "كل ذكرى معاك ليها مكانة خاصة في قلبي، وعايزين نصنع المزيد مع بعض."}</p>
          <button type="button" onClick={() => { setStep(0); setIndex(0); }} className="btn btn-lime btn-sm mt-8">
            <RotateCcw className="size-4" /> ارجع للبداية
          </button>
          <div className="mt-8"><SceneDots count={4} index={step} onPick={setStep} /></div>
        </Scene>
      ) : null}
    </div>
  );
}
