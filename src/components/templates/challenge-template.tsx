"use client";

import { useEffect, useMemo, useState } from "react";
import { Brain, RotateCcw, Trophy } from "lucide-react";
import { Fx, ProgressBar, Scene, useFx, type TplProps } from "./shared";
import { DEFAULT_QUIZ } from "@/lib/templates";
import { playSound } from "@/lib/sound";

function useCountUp(target: number, run: boolean, duration = 900) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, duration]);
  return value;
}

export function ChallengeTemplate({ recipient, sender, message, config }: TplProps) {
  const questions = useMemo(() => (config.questions && config.questions.length >= 5 ? config.questions : DEFAULT_QUIZ), [config.questions]);
  const [phase, setPhase] = useState<"intro" | "quiz" | "result">("intro");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const fx = useFx("confetti");

  const score = useMemo(() => answers.reduce((acc, chosen, i) => acc + (questions[i] && chosen === questions[i].answer ? 1 : 0), 0), [answers, questions]);
  const shownScore = useCountUp(score, phase === "result");
  const percent = Math.round((score / questions.length) * 100);

  const tier =
    score >= 9 ? { emoji: "🧠💛", title: "أسطورة الصداقة!", text: "أنت فعلاً أعز صديق وعارفني حفظ" }
    : score >= 6 ? { emoji: "🎉", title: "صديق وفيّ جداً", text: "معظم الحاجات بينا واضحة، صداقة قوية" }
    : score >= 3 ? { emoji: "🙂", title: "صاحب مقرب", text: "لسه في حاجات محتاج تعرفها عني 😄" }
    : { emoji: "😄", title: "لسه في البداية", text: "محتاجين نطلع ونقعد أكتر عشان تعرفني!" };

  function choose(optionIndex: number) {
    if (answers[index] !== undefined) return;
    const next = [...answers];
    next[index] = optionIndex;
    setAnswers(next);
    playSound(optionIndex === questions[index].answer ? "success" : "tap");
    window.setTimeout(() => {
      if (index < questions.length - 1) {
        setIndex((i) => i + 1);
      } else {
        setPhase("result");
        fx.pop("confetti");
        playSound("success");
      }
    }, 300);
  }

  function restart() {
    setAnswers([]);
    setIndex(0);
    setPhase("intro");
  }

  return (
    <div className="w-full">
      <Fx fire={fx.fire} effect={fx.effect} count={52} />

      {phase === "intro" ? (
        <Scene className="flex min-h-[560px] flex-col items-center justify-center rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#E7FFB0] via-[#E6D8FF] to-[#FFD1BD] p-7 text-center shadow-hard">
          <span className="floaty grid size-28 place-items-center rounded-[2.2rem] border-4 border-ink bg-white text-7xl shadow-hard" style={{ ["--r" as string]: "4deg" }}>🧩</span>
          <p className="chip mt-7 bg-white"><Brain className="size-4" /> تحدي أعز صديق · 10 أسئلة</p>
          <h2 className="mt-5 font-display text-[clamp(2.5rem,8vw,4.4rem)] leading-[1.02]">جاهز يا {recipient || "بطل"}؟</h2>
          <p className="mt-3 max-w-sm text-lg font-bold leading-8 text-ink-soft">جاوب على 10 أسئلة عني، وشوف درجة معرفتك بصاحبك {sender ? `(${sender})` : ""}!</p>
          <button type="button" onClick={() => setPhase("quiz")} className="btn btn-ink btn-lg mt-8">ابدأ التحدي 🚀</button>
        </Scene>
      ) : null}

      {phase === "quiz" ? (
        <Scene className="rounded-[2rem] border-2 border-ink bg-white p-6 shadow-hard sm:p-8">
          <div className="mb-2 flex items-center justify-between text-sm font-bold">
            <span className="chip bg-[#E7FFB0]">س {index + 1} / {questions.length}</span>
            <span className="tabular-nums text-muted">{answers.filter((a) => a !== undefined).length} إجابة</span>
          </div>
          <ProgressBar index={index} count={questions.length} tone="bg-[#6D28D9]" />

          <h3 key={questions[index].id} className="scene-enter mt-6 min-h-[4.5rem] text-center font-display text-[clamp(1.7rem,5.5vw,2.5rem)] leading-snug">
            {questions[index].q}
          </h3>

          <div className="mt-5 grid gap-2.5">
            {questions[index].options.map((option, oi) => {
              const chosen = answers[index] === oi;
              const revealed = answers[index] !== undefined;
              const correct = questions[index].answer === oi;
              let cls = "bg-white hover:-translate-y-0.5 hover:bg-lime/40";
              if (revealed && correct) cls = "bg-lime border-ink shadow-hard-sm";
              else if (chosen && !correct) cls = "bg-flame/25 border-ink";
              else if (revealed) cls = "bg-paper opacity-70";
              return (
                <button
                  key={oi}
                  type="button"
                  onClick={() => choose(oi)}
                  disabled={revealed}
                  className={`flex w-full items-center gap-3 rounded-2xl border-2 border-ink/80 px-4 py-3 text-end text-[15px] font-bold transition duration-150 sm:text-base ${cls}`}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-white font-display text-base">{["أ", "ب", "ج", "د"][oi]}</span>
                  <span className="flex-1">{option}</span>
                  {revealed && correct ? <span>✅</span> : chosen && !correct ? <span>❌</span> : null}
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex items-center justify-between">
            <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className="btn btn-white btn-sm disabled:opacity-40">السابق</button>
            <button type="button" onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))} disabled={answers[index] === undefined || index === questions.length - 1} className="btn btn-white btn-sm disabled:opacity-40">تخطّي</button>
          </div>
        </Scene>
      ) : null}

      {phase === "result" ? (
        <Scene className="flex min-h-[560px] flex-col items-center justify-center rounded-[2rem] border-2 border-ink bg-gradient-to-b from-[#241247] to-[#6D28D9] p-7 text-center text-paper shadow-hard">
          <p className="chip bg-white"><Trophy className="size-4" /> نتيجة التحدي</p>

          <div className="relative mt-8 grid size-44 place-items-center">
            <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
              <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="12" />
              <circle
                cx="60" cy="60" r="52" fill="none" stroke="#D9FF4F" strokeWidth="12" strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 52}
                strokeDashoffset={2 * Math.PI * 52 * (1 - shownScore / questions.length)}
                style={{ transition: "stroke-dashoffset .2s linear" }}
              />
            </svg>
            <div className="text-center">
              <p className="font-display text-6xl leading-none text-lime">{shownScore}</p>
              <p className="mt-1 text-sm font-bold text-paper/75">من {questions.length} · {percent}%</p>
            </div>
          </div>

          <p className="mt-6 text-6xl">{tier.emoji}</p>
          <h3 className="mt-3 font-display text-[clamp(2.2rem,8vw,3.8rem)] leading-tight">{tier.title}</h3>
          <p className="mt-2 max-w-sm text-lg font-bold leading-8 text-paper/85">{tier.text}</p>
          <p className="mx-auto mt-5 max-w-md whitespace-pre-wrap break-words rounded-2xl border-2 border-paper/25 bg-white/10 p-4 text-base leading-8">{config.closing || message || "شكراً إنك لعبت التحدي! أنت صديق رائع."}</p>

          <button type="button" onClick={restart} className="btn btn-lime btn-sm mt-7">
            <RotateCcw className="size-4" /> العب تاني
          </button>
        </Scene>
      ) : null}
    </div>
  );
}
