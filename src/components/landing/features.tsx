import type { ReactNode } from "react";
import { Bell, CalendarClock, MessageCircleHeart, Sparkles, WandSparkles } from "lucide-react";
import { EffectDemo, Reveal } from "@/components/motion";
import { Chip } from "@/components/ui";
import { REACTIONS } from "@/lib/gifts";

function FeatureCard({ tone, icon, title, text, children, className = "" }: { tone: string; icon: ReactNode; title: string; text: string; children?: ReactNode; className?: string }) {
  return (
    <div className={`card tilt flex h-full flex-col p-6 sm:p-7 ${tone} ${className}`}>
      {icon}
      <h3 className="mt-5 font-display text-2xl leading-tight sm:text-3xl">{title}</h3>
      <p className="mt-3 leading-7 text-ink-soft">{text}</p>
      {children ? <div className="mt-auto pt-6">{children}</div> : null}
    </div>
  );
}

export function Features() {
  return (
    <section id="features" className="scroll-mt-24 overflow-x-clip border-y-2 border-ink bg-white py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        <Reveal className="text-center">
          <Chip tone="flame">جديد في فرحة ديجيتال ✳</Chip>
          <h2 className="mt-5 font-display text-[clamp(2.4rem,5vw,4.2rem)] leading-[1.08]">هدايا بتتحرك، وبتستنى، وبترد.</h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg leading-8 text-ink-soft">كل التفاصيل الصغيرة اللي بتحوّل رسالة عادية للحظة الناس بتفتكرها.</p>
        </Reveal>

        {/* Desktop: the first card stretches across both rows; mobile: a clean single column. */}
        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-3 lg:grid-rows-2 lg:auto-rows-fr">
          <Reveal className="h-full min-w-0 lg:row-span-2">
            <div className="card flex h-full flex-col overflow-hidden bg-lilac p-5 sm:p-7">
              <Sparkles className="size-8" />
              <h3 className="mt-5 font-display text-2xl leading-tight sm:text-3xl">تأثيرات فتح تخطف القلب</h3>
              <p className="mt-3 leading-7 text-ink-soft">كونفيتي، قلوب، أو نجوم. اختار التأثير اللي هيطير أول ما المستلم يفتح هديته. جرّبه بنفسك هنا 👇</p>
              <div className="mt-6 flex min-w-0 flex-1 flex-col">
                <EffectDemo />
              </div>
            </div>
          </Reveal>

          <Reveal className="h-full min-w-0" delay={80}>
            <FeatureCard tone="bg-lime" icon={<CalendarClock className="size-8" />} title="مفاجأة بميعاد" text="الهدية تفضل مقفولة بعدّاد تنازلي لحد اللحظة اللي تختارها.">
              <div className="flex gap-2">
                {[["00", "يوم"], ["03", "ساعة"], ["41", "دقيقة"]].map(([value, unit]) => (
                  <div key={unit} className="min-w-0 flex-1 rounded-2xl border-2 border-ink bg-white py-2 text-center">
                    <span className="block font-display text-3xl leading-none">{value}</span>
                    <span className="text-[11px] font-bold">{unit}</span>
                  </div>
                ))}
              </div>
            </FeatureCard>
          </Reveal>

          <Reveal className="h-full min-w-0" delay={160}>
            <FeatureCard tone="bg-peach" icon={<MessageCircleHeart className="size-8" />} title="ردود فعل حقيقية" text="المستلم يرد برياكشن وكلمتين، وتوصلك في لوحة التحكم.">
              <div className="flex justify-between gap-1">
                {REACTIONS.map((emoji, i) => (
                  <span key={emoji} className="float-soft grid size-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-white text-xl sm:size-11 sm:text-2xl" style={{ animationDelay: `${i * -0.6}s` }}>{emoji}</span>
                ))}
              </div>
            </FeatureCard>
          </Reveal>

          <Reveal className="h-full min-w-0" delay={80}>
            <FeatureCard tone="bg-mint" icon={<WandSparkles className="size-8" />} title="«ألهمني» برسالة" text="مش لاقي الكلام؟ أفكار رسائل جاهزة لكل مناسبة بضغطة.">
              <p className="caret rounded-2xl border-2 border-ink bg-white p-4 text-sm font-semibold leading-7">مفيش سبب... افتكرتك بس وحبيت أفرّحك.</p>
            </FeatureCard>
          </Reveal>

          <Reveal className="h-full min-w-0" delay={160}>
            <FeatureCard tone="bg-sky" icon={<Bell className="size-8" />} title="تعرف أول ما تتفتح" text="حالة كل هدية قدامك: مستنيّة، مجدولة، أو اتفتحت.">
              <div className="flex flex-wrap gap-2">
                <span className="pulse-ring chip bg-lime">اتفتحت ♥</span>
                <span className="chip bg-lilac">⏳ مجدولة</span>
                <span className="chip bg-peach">مستنيّة</span>
              </div>
            </FeatureCard>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
