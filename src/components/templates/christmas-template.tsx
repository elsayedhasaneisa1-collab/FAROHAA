"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, ArrowUpLeft, Check, Gift, Mail, RotateCcw, Snowflake, Sparkles, Star } from "lucide-react";
import { playSound } from "@/lib/sound";
import type { GiftConfig, TemplatePhoto } from "@/lib/templates";
import { Burst } from "@/components/motion";
import { Photo, type TplProps } from "./shared";
import { ChristmasGiftBox, ChristmasSnow, ChristmasTree, FestiveEnvelope } from "./christmas-art";
import "./christmas-magic.css";

const CHAPTERS = [
  { title: "ليلة سحرية", icon: Snowflake },
  { title: "رسالة سانتا", icon: Mail },
  { title: "مفاجأتك", icon: Gift },
  { title: "أمنية جديدة", icon: Star },
];

const DEFAULT_SANTA = "وصلتني رسالة من شخص بيحبك جداً… وطلب مني أخبّيلك مفاجأة في الليلة دي. خُد نفساً، وابتسم؛ في حاجات حلوة معمولة مخصوص علشانك. كريسماس دافئ لقلبك!";
const DEFAULT_WISH = "يا رب السنة الجديدة تكون أخفّ على قلبك، وأقرب لأحلامك، ومليانة ناس بتحبك بجد.";

export type ChristmasUnlocked = { message: string; config: GiftConfig | null; surpriseUrl: string };

type Props = TplProps & {
  /** Called only when the recipient taps the opening CTA. Preview uses supplied props instead. */
  onOpen?: () => Promise<ChristmasUnlocked | null>;
  onComplete?: () => void;
};

function SnowSwitch({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return <button type="button" className={`cm-weather ${active ? "is-active" : ""}`} aria-label={active ? "إيقاف تساقط الثلج" : "تشغيل تساقط الثلج"} aria-pressed={active} data-sound="toggle" onClick={onToggle}><Snowflake size={15} /><span>الثلج</span></button>;
}

function SantaMessage({ text, onRead }: { text: string; onRead: () => void }) {
  const [count, setCount] = useState(0);
  const skipRef = useRef(false);
  const done = count >= text.length;

  useEffect(() => {
    let cursor = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setInterval(() => {
      cursor = skipRef.current || reduced ? text.length : Math.min(text.length, cursor + 3);
      setCount(cursor);
      if (cursor >= text.length) {
        window.clearInterval(timer);
        onRead();
      }
    }, reduced ? 16 : 26);
    return () => window.clearInterval(timer);
  }, [text, onRead]);

  return <>
    <div className="cm-written-text">
      <p className="cm-text-reserve" aria-hidden="true">{text}</p>
      <p className={done ? "" : "cm-writing"} aria-hidden="true">{text.slice(0, count)}</p>
      <p className="sr-only">{text}</p>
    </div>
    {!done ? <button type="button" className="cm-text-link" onClick={() => { skipRef.current = true; }}>عرض الرسالة كاملة</button> : <span className="cm-read-mark"><Check size={13} /> وصلت بحب</span>}
  </>;
}

export function ChristmasTemplate({ recipient, sender, message, config, extraUrl, onOpen, onComplete }: Props) {
  const [chapter, setChapter] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unlocked, setUnlocked] = useState<ChristmasUnlocked | null>(null);
  const [openError, setOpenError] = useState("");
  const [snow, setSnow] = useState(true);
  const [envelope, setEnvelope] = useState<"sealed" | "opening" | "open">("sealed");
  const [read, setRead] = useState(false);
  const [box, setBox] = useState<"closed" | "untying" | "opening" | "revealed">("closed");
  const [wishLit, setWishLit] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [fire, setFire] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const mounted = useRef(true);
  const transitionLock = useRef(false);
  const busyEnvelope = useRef(false);
  const busyBox = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const content = unlocked ?? { message, config, surpriseUrl: extraUrl ?? "" };
  const custom = content.config ?? {};
  const santaText = custom.christmasMessage?.trim() || DEFAULT_SANTA;
  const wish = custom.newYearWish?.trim() || DEFAULT_WISH;
  const photos: TemplatePhoto[] = [
    ...(custom.photoUrl ? [{ id: "cover", url: custom.photoUrl, caption: "مفاجأة مخصوصة ليك" }] : []),
    ...(custom.photos ?? []),
  ].filter((photo, index, all) => photo.url && all.findIndex((item) => item.url === photo.url) === index).slice(0, 4);
  const currentPhoto = photos[photoIndex % Math.max(1, photos.length)];
  const safeRecipient = recipient.trim() || "شخص غالٍ";
  const safeSender = sender.trim() || "شخص بيحبك";
  const finishReading = useCallback(() => setRead(true), []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      timers.current.forEach(clearTimeout);
    };
  }, []);

  function later(fn: () => void, ms: number) {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => { if (mounted.current) fn(); }, reduced ? 16 : ms);
    timers.current.push(timer);
  }

  function transitionTo(next: number) {
    if (transitionLock.current || loading || next === chapter) return;
    transitionLock.current = true;
    setLeaving(true);
    playSound("whoosh");
    later(() => {
      setChapter(next);
      setFurthest((value) => Math.max(value, next));
      setLeaving(false);
      transitionLock.current = false;
      later(() => headingRef.current?.focus({ preventScroll: true }), 30);
    }, 240);
  }

  async function begin() {
    if (loading || transitionLock.current) return;
    setOpenError("");
    if (onOpen && !unlocked) {
      setLoading(true);
      try {
        const result = await onOpen();
        if (!mounted.current) return;
        if (!result) { setOpenError("تعذر فتح المفاجأة. حاول مرة أخرى."); playSound("error"); return; }
        setUnlocked(result);
      } catch {
        if (mounted.current) setOpenError("الاتصال انقطع لحظة. المفاجأة مستنياك، جرّب تاني.");
        playSound("error");
        return;
      } finally {
        if (mounted.current) setLoading(false);
      }
    }
    playSound("open");
    transitionTo(1);
  }

  function openEnvelope() {
    if (busyEnvelope.current || envelope !== "sealed") return;
    busyEnvelope.current = true;
    setEnvelope("opening");
    playSound("whoosh");
    later(() => { setEnvelope("open"); busyEnvelope.current = false; playSound("pop"); }, 900);
  }

  function openBox() {
    if (busyBox.current || box !== "closed") return;
    busyBox.current = true;
    setBox("untying");
    playSound("pop");
    later(() => { setBox("opening"); playSound("open"); }, 600);
    later(() => {
      setBox("revealed"); busyBox.current = false;
      setFire((value) => value + 1); playSound("success");
    }, 1650);
  }

  function lightWish() {
    if (wishLit) { setFire((value) => value + 1); playSound("pop"); return; }
    setWishLit(true);
    setFire((value) => value + 1);
    playSound("success");
    onComplete?.();
  }

  function replay() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    busyEnvelope.current = false;
    busyBox.current = false;
    transitionLock.current = false;
    setEnvelope("sealed"); setBox("closed"); setWishLit(false); setRead(false);
    setPhotoIndex(0); setFurthest(0); setChapter(0); setLeaving(false);
    playSound("whoosh");
  }

  return (
    <section className="cm-experience" aria-label="Christmas Magic — سحر الكريسماس">
      <div className="cm-scenery" aria-hidden="true" />
      <div className="cm-vignette" aria-hidden="true" />
      {snow ? <ChristmasSnow /> : null}
      <Burst fire={fire} effect="stars" count={32} spread={.85} />

      <header className="cm-topbar">
        <div className="cm-edition" dir="ltr"><span>✦</span> FAROHAA <i /> WINTER EDITION</div>
        <SnowSwitch active={snow} onToggle={() => setSnow((value) => !value)} />
      </header>

      <div className="cm-light-wire" aria-hidden="true">{Array.from({ length: 13 }, (_, index) => <i key={index} style={{ "--bulb-index": index } as CSSProperties} />)}</div>

      <div className={`cm-story ${leaving ? "is-leaving" : ""}`} data-christmas-chapter={chapter}>
        {chapter === 0 ? (
          <div className="cm-chapter cm-intro">
            <div className="cm-eyebrow" dir="ltr">A LITTLE MAGIC, JUST FOR YOU</div>
            <h2 className="cm-title" ref={headingRef} tabIndex={-1}><span>في الليلة دي،</span><strong>{safeRecipient}</strong></h2>
            <p className="cm-intro-copy">في حد خبّالك فرحة تحت الشجرة.<br />استعد لليلة معمولة علشانك.</p>
            <div className="cm-tree-scene"><ChristmasTree /><span className="cm-tree-ground" /></div>
            <p className="cm-handwritten" dir="ltr">Christmas Magic</p>
            <button type="button" onClick={() => void begin()} disabled={loading} data-sound="none" className="btn cm-button cm-button-primary">
              <Gift size={17} />{loading ? "بنجهز مفاجأتك…" : "افتح مفاجأتك"}<ArrowLeft size={17} />
            </button>
            {openError ? <p className="cm-error" role="alert">{openError}</p> : null}
            <p className="cm-dedication">من <b>{safeSender}</b>، بحبّ أكبر من أي هدية.</p>
          </div>
        ) : null}

        {chapter === 1 ? (
          <div className="cm-chapter cm-santa">
            <div className="cm-eyebrow" dir="ltr">01 — A LETTER FROM THE NORTH POLE</div>
            <h2 className="cm-section-title" ref={headingRef} tabIndex={-1}>البريد جابلك حاجة…</h2>
            <p className="cm-subtitle">مش كل الرسايل بتوصل بالطريقة العادية. 🎅</p>
            {envelope !== "open" ? <>
              <button type="button" className="cm-envelope-button" aria-label="افتح ظرف سانتا" disabled={envelope === "opening"} data-sound="none" onClick={openEnvelope}><FestiveEnvelope opened={envelope === "opening"} /></button>
              <p className="cm-interaction-hint">{envelope === "opening" ? "سانتا بيفتحلك الرسالة…" : "المس الختم لفتح الظرف"}</p>
            </> : <article className="cm-letter cm-reveal" aria-label="رسالة الكريسماس الشخصية">
              <div className="cm-letter-header"><span dir="ltr">SANTA’S POST OFFICE</span><span className="cm-letter-stamp">🎅</span></div>
              <span className="cm-letter-rule" />
              <p className="cm-letter-to">إلى {safeRecipient}،</p>
              <SantaMessage key={santaText} text={santaText} onRead={finishReading} />
              <div className="cm-letter-signature"><span>بحب ودفا،</span><strong>{safeSender}</strong><span className="cm-letter-seal">✦</span></div>
            </article>}
            <div className="cm-scene-nav">
              <button type="button" className="cm-back" onClick={() => transitionTo(0)}><ArrowRight size={15} />الليلة السحرية</button>
              <button type="button" disabled={envelope !== "open" || !read} data-sound="none" className="btn cm-button cm-button-primary" onClick={() => transitionTo(2)}>صندوق المفاجأة<ArrowLeft size={16} /></button>
            </div>
          </div>
        ) : null}

        {chapter === 2 ? (
          <div className="cm-chapter cm-surprise">
            <div className="cm-eyebrow" dir="ltr">02 — WRAPPED WITH LOVE</div>
            <h2 className="cm-section-title" ref={headingRef} tabIndex={-1}>{box === "revealed" ? "الفرحة دي… علشانك." : "في حاجة تحت الشجرة ليك."}</h2>
            <p className="cm-subtitle">{box === "revealed" ? "أجمل الهدايا مش في تمنها… في اللي بيهديها." : "فكّ الشريط، وسيب السحر يكمل الحكاية."}</p>
            {box !== "revealed" ? <>
              <button type="button" className="cm-box-button" aria-label="افتح صندوق مفاجأة الكريسماس" onClick={openBox} disabled={box !== "closed"} data-sound="none"><ChristmasGiftBox phase={box} /></button>
              <p className="cm-interaction-hint">{box === "closed" ? "المس الصندوق علشان تفك الشريط" : box === "untying" ? "بنفك الشريط…" : "والمفاجأة بتظهر ✨"}</p>
            </> : <div className="cm-gift-reveal cm-reveal">
              <figure className="cm-polaroid">
                {currentPhoto ? <Photo key={currentPhoto.url} src={currentPhoto.url} alt={currentPhoto.caption || `صورة هدية ${safeRecipient}`} className="cm-personal-photo" imgClassName="cm-image-in" /> : <div className="cm-photo-empty"><ChristmasTree small /><span>أنت أحلى هدية.</span></div>}
                <figcaption><span>{currentPhoto?.caption || "لحظة حلوة، لحد غالي."}</span><span>♥</span></figcaption>
                {photos.length > 1 ? <div className="cm-photo-controls"><button type="button" aria-label="الصورة السابقة" onClick={() => setPhotoIndex((value) => (value - 1 + photos.length) % photos.length)}><ArrowRight size={16} /></button><span>{photoIndex + 1} / {photos.length}</span><button type="button" aria-label="الصورة التالية" onClick={() => setPhotoIndex((value) => (value + 1) % photos.length)}><ArrowLeft size={16} /></button></div> : null}
              </figure>
              <div className="cm-gift-note"><Sparkles size={19} /><p>{content.message || "في الليلة دي، حبيت أقولك إن وجودك بيخلّي كل حاجة أحلى. كل كريسماس وإنت بخير وبقلب دافئ."}</p><span>— {safeSender}</span></div>
              {content.surpriseUrl ? <a href={content.surpriseUrl} target="_blank" rel="noopener noreferrer" data-sound="send" className="btn cm-button cm-button-extra">وفي هدية كمان<ArrowUpLeft size={16} /></a> : null}
            </div>}
            <div className="cm-scene-nav"><button type="button" className="cm-back" onClick={() => transitionTo(1)}><ArrowRight size={15} />رسالة سانتا</button><button type="button" disabled={box !== "revealed"} data-sound="none" className="btn cm-button cm-button-primary" onClick={() => transitionTo(3)}>لسه في أمنية<Star size={16} /></button></div>
          </div>
        ) : null}

        {chapter === 3 ? (
          <div className={`cm-chapter cm-finale ${wishLit ? "is-lit" : ""}`}>
            <div className="cm-eyebrow" dir="ltr">03 — MAY YOUR NEXT CHAPTER SHINE</div>
            <h2 className="cm-section-title" ref={headingRef} tabIndex={-1}>{wishLit ? "لسنة تشبه أحلامك." : "النجمة دي شايلة أمنية."}</h2>
            <p className="cm-subtitle">{wishLit ? `أمنية مخصوصة ليك، يا ${safeRecipient}.` : "المس النجمة… وخلّي السنة الجديدة تنوّر."}</p>
            <button type="button" className={`cm-wish-star ${wishLit ? "is-lit" : ""}`} aria-label={wishLit ? "احتفل بأمنية السنة الجديدة" : "أضئ أمنية السنة الجديدة"} onClick={lightWish} data-sound="none"><span className="cm-star-halo" /><svg viewBox="0 0 100 100" aria-hidden="true"><path d="m50 5 12 29 32 3-24 22 7 31-27-16-27 16 7-31L6 37l32-3L50 5Z" fill="currentColor" stroke="#9d793d" strokeWidth="1" /><path d="M50 5v49l27 36-7-31 24-22-32-3L50 5Z" fill="#cfa55c" opacity=".45" /></svg></button>
            {wishLit ? <div className="cm-wish-card cm-reveal"><span className="cm-wish-line" /><p>{wish}</p><span className="cm-wish-line" /><div className="cm-final-signature">بكل الحب، {safeSender} ♥</div></div> : <p className="cm-interaction-hint">أمنية واحدة… وفرحة تكفي سنة.</p>}
            {wishLit ? <>
              <p className="cm-closing cm-reveal">{custom.closing?.trim() || "كل كريسماس وإنت بخير. الحلو لسه جاي."}</p>
              <span className="cm-finale-en" dir="ltr">Merry Christmas & a little more magic.</span>
              <div className="cm-finale-actions"><button type="button" className="btn cm-button cm-button-primary" onClick={replay}><RotateCcw size={15} />عيش الليلة من جديد</button><button type="button" className="cm-back" onClick={() => transitionTo(2)}><Gift size={14} />شوف هديتك</button></div>
            </> : <button type="button" className="cm-back cm-finale-back" onClick={() => transitionTo(2)}><ArrowRight size={15} />ارجع لهديتك</button>}
            <div className="cm-finale-trees" aria-hidden="true"><ChristmasTree small /><ChristmasTree small /></div>
          </div>
        ) : null}
      </div>

      <nav className="cm-progress" aria-label="مراحل تجربة الكريسماس">
        {CHAPTERS.map((item, index) => {
          const Icon = item.icon;
          const allowed = index <= furthest && !loading && !leaving;
          return <button key={item.title} type="button" className={`cm-progress-step ${chapter === index ? "is-current" : ""} ${index < furthest ? "is-visited" : ""}`} aria-current={chapter === index ? "step" : undefined} aria-label={item.title} disabled={!allowed} onClick={() => { if (index === 0 && chapter !== 0) transitionTo(0); else if (allowed) transitionTo(index); }}><span>{index < chapter ? <Check size={13} /> : <Icon size={13} />}</span><b>{item.title}</b></button>;
        })}
      </nav>
      <footer className="cm-credit"><span>صُنعت بحب على</span><strong>فرحة ديجيتال</strong><span className="cm-credit-star">✦</span><span dir="ltr">CHRISTMAS MAGIC</span></footer>
    </section>
  );
}
