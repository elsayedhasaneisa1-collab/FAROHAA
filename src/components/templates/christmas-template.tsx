"use client";

import { useEffect, useMemo, useState } from "react";
import { Gift, RotateCcw, Sparkles } from "lucide-react";
import { Fx, Photo, Scene, SceneDots, useFx, type TplProps } from "./shared";
import { playSound } from "@/lib/sound";

const SNOW_COUNT = 26;

function Snow({ dense = false }: { dense?: boolean }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: dense ? SNOW_COUNT + 8 : SNOW_COUNT }, (_, i) => ({
        left: (i * 41 + 7) % 100,
        delay: -((i * 0.83) % 9),
        duration: 6.5 + ((i * 7) % 7),
        size: 4 + ((i * 5) % 6),
        opacity: 0.45 + ((i * 3) % 4) * 0.14,
        drift: ((i % 2 === 0 ? 1 : -1) * (10 + (i % 5) * 7)).toFixed(0),
      })),
    [dense],
  );

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {flakes.map((flake, i) => (
        <span
          key={i}
          className="xmas-snow absolute -top-5 rounded-full bg-white"
          style={
            {
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              opacity: flake.opacity,
              animationDelay: `${flake.delay}s`,
              animationDuration: `${flake.duration}s`,
              ["--drift" as string]: `${flake.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

function ChristmasTree({ compact = false }: { compact?: boolean }) {
  const bulbs = [
    { cx: 100, cy: 92, color: "#FF5A36", delay: "0s" },
    { cx: 76, cy: 126, color: "#F6C453", delay: ".3s" },
    { cx: 124, cy: 128, color: "#7CFFB2", delay: ".6s" },
    { cx: 62, cy: 166, color: "#FFB8D1", delay: ".9s" },
    { cx: 138, cy: 166, color: "#9FD8FF", delay: "1.2s" },
    { cx: 100, cy: 150, color: "#F6C453", delay: ".45s" },
  ];

  return (
    <svg
      viewBox="0 0 200 230"
      className={`${compact ? "w-36 sm:w-40" : "w-52 sm:w-60"} xmas-glow h-auto`}
      role="img"
      aria-label="شجرة كريسماس مضيئة"
    >
      <defs>
        <linearGradient id="xmasTree" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2FBF71" />
          <stop offset="100%" stopColor="#0B5C3D" />
        </linearGradient>
        <radialGradient id="xmasStarGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF3B0" stopOpacity="1" />
          <stop offset="100%" stopColor="#F6C453" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="100" cy="24" r="24" fill="url(#xmasStarGlow)" className="xmas-twinkle" />
      <path
        d="M100 8 L105 20 L118 21 L108 29 L111 42 L100 35 L89 42 L92 29 L82 21 L95 20 Z"
        fill="#FFE08A"
        stroke="#151311"
        strokeWidth="2.5"
        strokeLinejoin="round"
        className="xmas-twinkle"
      />

      <rect x="91" y="194" width="18" height="28" rx="5" fill="#7C4A21" stroke="#151311" strokeWidth="3" />
      <path d="M100 36 L54 106 H78 L38 166 H162 L122 106 H146 Z" fill="url(#xmasTree)" stroke="#073B27" strokeWidth="4" strokeLinejoin="round" />
      <path d="M100 36 L54 106 H78 L38 166 H100 Z" fill="#FFFFFF" opacity=".08" />
      <path d="M62 111 Q100 126 138 111" fill="none" stroke="#F6C453" strokeWidth="4" strokeLinecap="round" opacity=".9" className="xmas-lights" />
      <path d="M49 157 Q100 176 151 157" fill="none" stroke="#FF5A36" strokeWidth="4" strokeLinecap="round" opacity=".85" className="xmas-lights" style={{ animationDelay: ".7s" }} />

      {bulbs.map((bulb, i) => (
        <g key={i} className="xmas-bulb" style={{ color: bulb.color, animationDelay: bulb.delay }}>
          <circle cx={bulb.cx} cy={bulb.cy} r="6.5" fill={bulb.color} stroke="#151311" strokeWidth="2" />
          <circle cx={bulb.cx - 2} cy={bulb.cy - 2} r="1.8" fill="#FFFFFF" opacity=".85" />
        </g>
      ))}

      <ellipse cx="100" cy="224" rx="58" ry="7" fill="#071224" opacity=".22" />
    </svg>
  );
}

function Envelope({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="افتح ظرف رسالة سانتا"
      className="group relative mx-auto block w-full max-w-sm outline-offset-8"
    >
      <div className="relative aspect-[4/3] w-full">
        <div className="absolute inset-x-0 bottom-0 top-12 rounded-[1.7rem] border-4 border-ink bg-[#B91C3C] shadow-hard" />
        <div className="absolute inset-x-5 bottom-4 top-16 rounded-2xl border-2 border-ink/25 bg-[#FFF8E8] transition-transform duration-700" style={{ transform: open ? "translateY(-34%)" : "translateY(0)" }} />
        <div
          className="absolute inset-x-0 top-12 z-20 h-32 origin-top rounded-t-[1.7rem] border-4 border-ink bg-[#D9274B] transition-transform duration-700"
          style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)", transform: open ? "rotateX(180deg)" : "rotateX(0)", backfaceVisibility: "hidden" }}
        />
        <div className="absolute inset-x-0 bottom-0 top-28 z-30 rounded-b-[1.7rem] border-4 border-t-0 border-ink bg-[#A81634]" style={{ clipPath: "polygon(0 18%, 50% 72%, 100% 18%, 100% 100%, 0 100%)" }} />
        <span
          className={`absolute left-1/2 top-[55%] z-40 grid size-20 -translate-x-1/2 place-items-center rounded-full border-4 border-ink bg-[#F6C453] text-4xl shadow-hard-sm transition-all duration-500 ${open ? "scale-0 opacity-0" : "xmas-seal"}`}
        >
          🎅
        </span>
        <span className={`absolute -bottom-9 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-ink bg-white px-4 py-2 text-sm font-black shadow-hard-sm transition ${open ? "opacity-0" : "group-hover:-translate-y-1"}`}>
          دوس لفتح الرسالة ✨
        </span>
      </div>
    </button>
  );
}

export function ChristmasTemplate({ recipient, sender, message, config, extraUrl }: TplProps) {
  const [scene, setScene] = useState(0);
  const [letterOpen, setLetterOpen] = useState(false);
  const [shownChars, setShownChars] = useState(0);
  const [boxStage, setBoxStage] = useState<"closed" | "opening" | "revealed">("closed");
  const [photoIndex, setPhotoIndex] = useState(0);
  const fx = useFx("stars");

  const photos = useMemo(
    () => [config.photoUrl, ...(config.photos ?? []).map((photo) => photo.url)].filter((url): url is string => Boolean(url)),
    [config.photoUrl, config.photos],
  );
  const activePhoto = photos[Math.min(photoIndex, Math.max(0, photos.length - 1))];
  const letterText = message?.trim() || "كل سنة وإنت بألف خير! عيد ميلاد مجيد وسنة جديدة مليانة فرحة وصحة وحب.";
  const wish = config.newYearWish?.trim() || "أتمنى لك سنة جديدة مليانة بالفرح والنجاح واللحظات اللي تفضل في القلب.";
  const giftMessage = config.giftMessage?.trim() || "هدية صغيرة من القلب لشخص غالي على القلب 🎄";

  useEffect(() => {
    if (scene !== 1 || !letterOpen || shownChars >= letterText.length) return;
    const id = window.setInterval(() => {
      setShownChars((value) => Math.min(letterText.length, value + 3));
    }, 22);
    return () => window.clearInterval(id);
  }, [scene, letterOpen, letterText, shownChars]);

  function openLetter() {
    if (letterOpen) return;
    setShownChars(0);
    setLetterOpen(true);
    fx.pop("stars");
    playSound("open");
  }

  function openBox() {
    if (boxStage !== "closed") return;
    setBoxStage("opening");
    fx.pop("confetti");
    playSound("open");
    window.setTimeout(() => {
      setBoxStage("revealed");
      fx.pop("hearts");
      playSound("success");
    }, 950);
  }

  function replay() {
    setScene(0);
    setLetterOpen(false);
    setShownChars(0);
    setBoxStage("closed");
    setPhotoIndex(0);
  }

  return (
    <div className="relative w-full">
      <Fx fire={fx.fire} effect={fx.effect} count={46} />

      {scene === 0 ? (
        <Scene className="relative flex min-h-[620px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-[radial-gradient(circle_at_50%_18%,#274B86_0%,#102A52_46%,#071529_100%)] p-6 text-center text-white shadow-hard">
          <Snow dense />
          <div className="pointer-events-none absolute -left-10 top-10 size-40 rounded-full bg-[#F6C453]/15 blur-2xl" />
          <div className="pointer-events-none absolute -right-8 bottom-16 size-44 rounded-full bg-[#D9274B]/20 blur-2xl" />

          <p className="chip relative z-10 bg-white/95 text-ink"><Sparkles className="size-4 text-flame" /> Christmas Magic</p>
          <div className="relative z-10 mt-4"><ChristmasTree /></div>

          <h2 className="xmas-name relative z-10 mt-4 max-w-full text-balance font-display text-[clamp(2.7rem,9vw,5rem)] leading-[1.02] text-white drop-shadow-[0_5px_0_rgba(0,0,0,.35)]">
            {recipient || "يا غالي"}
          </h2>
          <p className="relative z-10 mt-3 max-w-md text-balance text-base font-bold leading-8 text-[#EAF6FF]/90 sm:text-lg">
            ليلة كريسماس ساحرة مستنياك فيها رسالة من القلب، صندوق مفاجأة، وأمنية للسنة الجديدة 🎄✨
          </p>

          <button type="button" onClick={() => { setScene(1); playSound("pop"); }} className="btn btn-lime btn-lg relative z-10 mt-8">
            افتح مفاجأتك <Gift className="size-5" />
          </button>
          <div className="relative z-10 mt-7"><SceneDots count={4} index={scene} onPick={setScene} /></div>
        </Scene>
      ) : null}

      {scene === 1 ? (
        <Scene className="relative overflow-hidden rounded-[2rem] border-2 border-ink bg-[linear-gradient(160deg,#7F1D1D_0%,#123B2C_72%)] p-6 shadow-hard sm:p-8">
          <Snow />
          <div className="relative z-10">
            <p className="chip mx-auto w-fit bg-white">🎅 رسالة سانتا</p>

            {!letterOpen ? (
              <div className="py-12 sm:py-16">
                <Envelope open={letterOpen} onClick={openLetter} />
              </div>
            ) : (
              <div className="scene-enter mx-auto mt-8 max-w-lg rounded-[1.7rem] border-2 border-ink bg-[#FFFDF4] p-6 text-center text-ink shadow-hard sm:p-9">
                <p className="font-display text-3xl text-[#B91C3C]">{config.letterTitle || "رسالة سانتا 🎅"}</p>
                <div className="mx-auto my-5 h-[3px] w-24 rounded-full bg-[#F6C453]" />
                <p className="min-h-[9rem] whitespace-pre-wrap break-words text-start text-lg font-semibold leading-[2] text-ink sm:text-xl">
                  {letterText.slice(0, shownChars)}
                  {shownChars < letterText.length ? <span className="caret" aria-hidden="true" /> : null}
                </p>
                <p className="mt-6 text-end font-display text-2xl text-[#0F766E]">— {config.signature || sender || "سانتا"}</p>
                {shownChars >= letterText.length ? (
                  <button type="button" onClick={() => setScene(2)} className="btn btn-flame btn-lg mt-8 w-full">
                    التالي: صندوق المفاجأة 🎁
                  </button>
                ) : (
                  <button type="button" onClick={() => setShownChars(letterText.length)} className="btn btn-white btn-sm mt-6">
                    إظهار الرسالة كاملة
                  </button>
                )}
              </div>
            )}

            <div className="mt-7 flex items-center justify-between gap-3">
              <button type="button" onClick={() => setScene(0)} className="btn btn-white btn-sm">السابق</button>
              <SceneDots count={4} index={scene} onPick={setScene} />
              <span className="w-[4.5rem]" />
            </div>
          </div>
        </Scene>
      ) : null}

      {scene === 2 ? (
        <Scene className="relative flex min-h-[620px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-[radial-gradient(circle_at_50%_20%,#173B2E_0%,#0B241C_58%,#071529_100%)] p-6 text-center text-white shadow-hard">
          <Snow dense />

          {boxStage !== "revealed" ? (
            <div className="relative z-10 flex w-full flex-col items-center">
              <p className="chip bg-white/95 text-ink">🎁 صندوق المفاجأة</p>
              <h3 className="mt-5 font-display text-[clamp(2.2rem,7vw,3.6rem)] leading-tight">
                {boxStage === "closed" ? "دوس على الصندوق" : "المفاجأة بتتفتح..."}
              </h3>

              <button type="button" onClick={openBox} aria-label="افتح صندوق المفاجأة" className="relative mt-10 block max-w-full outline-offset-8">
                <div className="relative h-56 w-60 sm:h-64 sm:w-72">
                  <div className="absolute inset-x-0 bottom-0 top-24 rounded-[1.5rem] border-4 border-ink bg-[#B91C3C] shadow-hard" />
                  <div className="absolute bottom-0 left-1/2 top-24 w-[18%] -translate-x-1/2 border-x-4 border-ink bg-[#F6C453]" />
                  <div
                    className="absolute inset-x-[-6%] top-16 z-20 h-16 rounded-[1.2rem] border-4 border-ink bg-[#D9274B] shadow-hard-sm transition-all duration-[1000ms] ease-[cubic-bezier(.2,.9,.3,1.3)]"
                    style={boxStage === "opening" ? { transform: "translateY(-76px) rotate(-16deg)", opacity: 0.96 } : undefined}
                  >
                    <div className="absolute inset-y-0 left-1/2 w-[16%] -translate-x-1/2 border-x-4 border-ink bg-[#F6C453]" />
                    <span className="absolute -top-10 left-1/2 -translate-x-1/2 text-5xl">🎄</span>
                  </div>
                  <div className={`absolute inset-x-6 top-24 z-10 h-12 rounded-full bg-[#F6C453] blur-lg transition-opacity duration-700 ${boxStage === "opening" ? "opacity-100" : "opacity-0"}`} />
                </div>
              </button>
              {boxStage === "closed" ? <p className="mt-9 text-sm font-bold text-white/75">فيه صورة ورسالة مستنيينك جوه ✨</p> : null}
            </div>
          ) : (
            <div className="scene-enter relative z-10 w-full max-w-lg">
              <p className="chip mx-auto w-fit bg-lime text-ink">🎉 المفاجأة وصلت</p>

              <div className="mx-auto mt-6 max-w-sm">
                {activePhoto ? (
                  <div className="overflow-hidden rounded-[1.8rem] border-4 border-[#F6C453] bg-white shadow-hard">
                    <Photo src={activePhoto} alt="صورة هدية الكريسماس" emoji="🎄" className="aspect-[4/3] w-full" />
                  </div>
                ) : (
                  <div className="mx-auto grid aspect-[4/3] w-full max-w-sm place-items-center rounded-[1.8rem] border-4 border-[#F6C453] bg-white/10 text-[7rem] shadow-hard">🎁</div>
                )}

                {photos.length > 1 ? (
                  <div className="mt-3 flex justify-center gap-2">
                    {photos.map((url, i) => (
                      <button
                        key={`${url}-${i}`}
                        type="button"
                        onClick={() => setPhotoIndex(i)}
                        aria-label={`الصورة ${i + 1}`}
                        className={`size-12 overflow-hidden rounded-xl border-2 transition ${i === photoIndex ? "border-lime scale-105 shadow-hard-sm" : "border-white/40 opacity-75 hover:opacity-100"}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <p className="mx-auto mt-6 max-w-md whitespace-pre-wrap break-words text-balance text-xl font-bold leading-9 text-white">{giftMessage}</p>

              {extraUrl ? (
                <a href={extraUrl} target="_blank" rel="noopener noreferrer" className="btn btn-lime btn-lg mt-7">
                  🎁 افتح الرابط الخاص بالمفاجأة
                </a>
              ) : null}

              <button type="button" onClick={() => setScene(3)} className="btn btn-flame btn-lg mt-7 w-full">
                المشهد الختامي ✨
              </button>
            </div>
          )}

          <div className="relative z-10 mt-8 w-full">
            <SceneDots count={4} index={scene} onPick={setScene} />
          </div>
        </Scene>
      ) : null}

      {scene === 3 ? (
        <Scene className="relative flex min-h-[620px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border-2 border-ink bg-[radial-gradient(circle_at_50%_12%,#1D4F3A_0%,#0A241B_52%,#06121F_100%)] p-6 text-center text-white shadow-hard">
          <Snow dense />
          <div className="pointer-events-none absolute left-1/2 top-10 -translate-x-1/2 opacity-90"><ChristmasTree compact /></div>
          <div className="relative z-10 mt-44 sm:mt-48">
            <p className="xmas-name font-display text-[clamp(2.5rem,9vw,4.8rem)] leading-[1.04] text-[#FFE08A] drop-shadow-[0_4px_0_rgba(0,0,0,.35)]">
              سنة جديدة سعيدة
            </p>
            <p className="mx-auto mt-5 max-w-md text-balance text-xl font-bold leading-10 text-white">{wish}</p>
            <p className="mx-auto mt-4 max-w-sm text-balance text-base font-semibold leading-8 text-[#DDF6E7]/90">
              كل سنة وأنت بخير يا {recipient || "غالي"} — من {config.signature || sender || "Santa"} مع أطيب أمنيات الكريسماس 🎄❤️
            </p>

            <div className="mt-8 flex flex-wrap justify-center gap-2 text-3xl" aria-hidden="true">
              <span className="xmas-bulb text-[#FF5A36]">🔴</span>
              <span className="xmas-bulb text-[#F6C453]" style={{ animationDelay: ".3s" }}>🟡</span>
              <span className="xmas-bulb text-[#7CFFB2]" style={{ animationDelay: ".6s" }}>🟢</span>
              <span className="xmas-bulb text-[#9FD8FF]" style={{ animationDelay: ".9s" }}>🔵</span>
            </div>

            <button type="button" onClick={replay} className="btn btn-white btn-sm mt-9">
              <RotateCcw className="size-4" /> شوف التجربة تاني
            </button>
          </div>
          <div className="relative z-10 mt-10"><SceneDots count={4} index={scene} onPick={setScene} /></div>
        </Scene>
      ) : null}
    </div>
  );
}
