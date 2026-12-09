import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Check, Heart, MoveUpLeft } from "lucide-react";
import { Faq } from "@/components/landing/faq";
import { Features } from "@/components/landing/features";
import { HowItWorks } from "@/components/landing/how-it-works";
import { GiftBoxArt, Reveal, RotatingWords } from "@/components/motion";
import { SiteHeader } from "@/components/site-header";
import { Chip, Logo } from "@/components/ui";
import { GIFT_FAQS } from "@/lib/gifts";
import { NAV_LINKS } from "@/lib/nav";
import { getAppOrigin } from "@/lib/queries";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const origin = await getAppOrigin();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "فرحة ديجيتال",
    url: origin,
    inLanguage: "ar",
    applicationCategory: "LifestyleApplication",
    operatingSystem: "Web",
    description: "هدايا رقمية شخصية تفرّح اللي بتحبهم: رسالة من قلبك، تأثير فتح، ميعاد، ورد فعل المستلم.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "EGP" },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader />

      <main className="w-full overflow-x-clip">
        <section className="relative overflow-hidden border-b-2 border-ink">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-20 pt-12 sm:px-5 lg:grid-cols-12 lg:gap-4 lg:pb-28 lg:pt-20">
            <div className="relative z-10 min-w-0 lg:col-span-6">
              <div className="rise-in"><Chip tone="lime"><span className="size-2 shrink-0 animate-pulse rounded-full bg-flame" /> المفاجآت الحلوة مش لازم تبقى غالية</Chip></div>
              <h1 className="rise-in mt-7 font-display text-[clamp(2.6rem,7vw,6.4rem)] leading-[1.02] tracking-tight sm:leading-[.98]" style={{ animationDelay: "100ms" }}>
                هدية كبيرة.<br />
                <span className="inline-block max-w-full -rotate-2 rounded-2xl border-2 border-ink bg-flame px-3 pb-1 shadow-hard transition duration-300 hover:rotate-1">بس بسعر صغير.</span>
              </h1>
              <p className="rise-in mt-8 grid max-w-[440px] grid-cols-[max-content_minmax(0,1fr)_max-content] items-center gap-2 font-display text-[clamp(1.3rem,3vw,2.3rem)]" style={{ animationDelay: "200ms" }}>
                فرّح
                <RotatingWords words={["ماما", "صاحبك", "حبيبتك", "زميلك", "أخوك الصغير", "نفسك"]} className="h-[1.8em] w-full rounded-xl border-2 border-ink bg-lime shadow-hard-sm" />
                في دقيقة.
              </p>
              <p className="rise-in mt-6 max-w-lg text-lg leading-9 text-ink-soft" style={{ animationDelay: "280ms" }}>
                اصنع هديتك بنفسك، عاين التجربة كاملة، وعدّلها في أي وقت بنفس الرابط. مسودتك محفوظة وصورك أخفّ، والفرحة توصل فوراً.
              </p>
              <div className="rise-in mt-9 flex flex-wrap gap-3" style={{ animationDelay: "360ms" }}>
                <Link href="/dashboard/new" className="btn btn-ink btn-lg">اصنع هديتك مجاناً <ArrowLeft className="size-5" /></Link>
                <a href="#how" className="btn btn-white btn-lg">جرّبها قبل ما تبدأ <MoveUpLeft className="size-4" /></a>
              </div>
              <p className="rise-in mt-5 flex items-center gap-2 text-sm font-bold text-ink-soft" style={{ animationDelay: "420ms" }}>
                <Check className="size-4 text-flame" /> من غير كارت بنكي. من غير تعقيد. من قلبك للقلب.
              </p>
            </div>

            <div className="relative mx-auto flex h-[500px] w-full max-w-[540px] items-center justify-center sm:h-[600px] lg:col-span-6">
              <div className="absolute inset-[8%] rotate-6 rounded-[3.5rem] border-2 border-ink bg-lilac" />
              <span className="float-soft absolute end-8 top-8 grid size-20 -rotate-12 place-items-center rounded-full border-2 border-ink bg-lime font-display text-xl shadow-hard-sm">مجاناً!</span>
              <span className="spin-slow absolute start-6 top-16 text-6xl">✳</span>
              <span className="float-soft absolute end-8 bottom-16 text-5xl text-flame" style={{ animationDelay: "-2s" }}>✦</span>
              <div className="float-soft absolute left-[8%] top-[17%] w-[77%]" style={{ animationDelay: "-1s" }}>
                <div className="-rotate-6 rounded-[2rem] border-2 border-ink bg-white p-5 shadow-hard-lg sm:p-7">
                  <span className="chip bg-peach text-xs">إلى: أحلى إنسانة في الدنيا ♥</span>
                  <p className="caret mt-5 font-display text-3xl leading-[1.2] sm:text-4xl">وجودك هو أحلى صدفة حصلتلي.</p>
                  <p className="mt-5 text-sm font-bold">— من حد بيحبك جداً</p>
                  <div className="mt-6 flex items-center justify-between border-t-2 border-dashed border-ink pt-4">
                    <span className="font-display text-2xl">فرحة ديجيتال</span>
                    <Heart className="size-5 animate-pulse fill-flame" />
                  </div>
                </div>
              </div>
              <div className="absolute bottom-[12%] right-[8%] animate-wiggle">
                <GiftBoxArt className="h-40 w-44 shadow-hard-lg sm:h-48 sm:w-52" />
              </div>
              <div className="float-soft absolute bottom-[7%] left-[3%]" style={{ animationDelay: "-3s" }}>
                <span className="block -rotate-6 rounded-full border-2 border-ink bg-lime px-5 py-2 font-display text-xl shadow-hard-sm">افتح المفاجأة! ↗</span>
              </div>
            </div>
          </div>
        </section>

        <div dir="ltr" className="w-full overflow-hidden border-b-2 border-ink bg-lime py-4">
          <div className="flex w-max animate-marquee gap-9 whitespace-nowrap font-display text-xl">
            {Array.from({ length: 4 }, (_, i) => (
              <span key={i} dir="rtl" className="flex items-center gap-9">
                مش لازم مناسبة عشان تفرّح حد <span className="text-flame">✳</span> هدية بميعاد وعدّاد تنازلي <span className="text-flame">✳</span> كونفيتي وقلوب ونجوم <span className="text-flame">✳</span> ثبّتها كتطبيق على موبايلك <span className="text-flame">✳</span>
              </span>
            ))}
          </div>
        </div>

        <Features />
        <HowItWorks />

        <section className="overflow-x-clip border-y-2 border-ink bg-ink py-20 text-paper">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-9 px-4 sm:px-5 md:grid-cols-2">
            <Reveal className="min-w-0">
              <span className="chip bg-lime">السعر الحقيقي</span>
              <h2 className="mt-5 font-display text-[clamp(2.5rem,5vw,4rem)] leading-[1.1]">الفرحة ما ينفعش يبقى ليها حد أدنى.</h2>
              <p className="mt-4 max-w-lg text-lg leading-8 text-paper/75">كل أدوات الإنشاء، والتأثيرات، والجدولة، والردود متاحة مجاناً. ولو هتضيف رابط لمحتوى مدفوع، المحتوى ده بتوفّره أنت بنفسك.</p>
              <Link href="/dashboard/new" className="btn btn-lime mt-7">جرّب دلوقتي مجاناً <ArrowLeft className="size-4" /></Link>
            </Reveal>
            <Reveal className="min-w-0 px-1" delay={150}>
              <div className="card mx-auto w-full max-w-md -rotate-1 bg-lime p-6 text-ink transition duration-500 hover:rotate-0 sm:-rotate-2 sm:p-10">
                <span className="chip bg-white">الخطة الحالية</span>
                <h3 className="mt-5 font-display text-4xl">قلب مفتوح</h3>
                <p className="mt-3 flex items-end gap-2"><span className="font-display text-8xl leading-none">0</span><span className="pb-2 font-display text-3xl">جنيه</span></p>
                <p className="text-sm font-bold">للأبد. من غير كارت بنكي.</p>
                <div className="my-6 h-[2px] bg-ink" />
                {["هدايا رقمية غير محدودة", "تأثيرات الفتح كلها", "جدولة بعدّاد تنازلي", "ردود فعل المستلمين", "تثبيت كتطبيق على الموبايل"].map((item) => (
                  <p key={item} className="mb-3 flex items-center gap-3 font-semibold"><Check className="size-5 shrink-0" />{item}</p>
                ))}
                <p className="mt-5 border-t-2 border-ink/20 pt-4 text-xs leading-6 text-ink-soft">الصور بتتضغط تلقائياً، مع حدود استخدام عادلة للمساحة والرفع عشان الخدمة تفضل سريعة للجميع.</p>
              </div>
            </Reveal>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 overflow-x-clip px-4 py-20 sm:px-5 lg:py-24">
          <Reveal className="text-center">
            <Chip tone="lilac">من حقك تسأل</Chip>
            <h2 className="mt-5 font-display text-[clamp(2.5rem,5vw,3.8rem)]">أسئلة قبل أول فرحة؟</h2>
          </Reveal>
          <div className="mt-10">
            <Faq items={GIFT_FAQS} />
          </div>
        </section>

        <section className="mx-auto max-w-7xl overflow-x-clip px-4 pb-20 sm:px-5">
          <Reveal>
            <div className="relative overflow-hidden rounded-[2.5rem] border-2 border-ink bg-flame p-6 shadow-hard-lg sm:p-14">
              <div className="float-soft absolute -end-16 -top-20 size-72 rounded-full border-2 border-ink bg-lime" />
              <div className="absolute -start-12 -bottom-14 size-48 rounded-full border-2 border-ink bg-lilac" />
              <div className="relative max-w-2xl">
                <span className="chip bg-white">هدية لحد في بالك؟</span>
                <h2 className="mt-6 font-display text-[clamp(2.8rem,5.5vw,4.7rem)] leading-[1.06]">خلّي النهارده يوم مميز لحد بتحبه.</h2>
                <p className="mt-4 text-lg">كل اللي محتاجه كلمة حلوة ودقيقة من وقتك.</p>
                <Link href="/dashboard/new" className="btn btn-ink btn-lg mt-8">اعمل أول هدية دلوقتي <ArrowLeft className="size-5" /></Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t-2 border-ink bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-5 py-10">
          <Link href="/"><Logo /></Link>
          <div className="flex flex-wrap gap-5 text-sm font-bold text-ink-soft">
            {NAV_LINKS.map((link) => <a key={link.href} href={link.href} className="hover:text-ink">{link.label}</a>)}
          </div>
          <p className="text-sm font-semibold text-muted">صُنعت بحب، عشان الحب ما يتكلّفش. © 2026 فرحة ديجيتال</p>
        </div>
      </footer>
    </>
  );
}
