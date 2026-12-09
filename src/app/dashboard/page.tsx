import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { ArrowLeft, Plus, Sparkles } from "lucide-react";
import { db } from "@/db";
import { gifts } from "@/db/schema";
import { GiftsList } from "@/components/gifts-list";
import { Chip, StatCard } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { toGiftRow } from "@/lib/gift-rows";
import { getAppOrigin } from "@/lib/queries";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [list, origin] = await Promise.all([
    db.select().from(gifts).where(eq(gifts.userId, user.id)).orderBy(desc(gifts.createdAt)),
    getAppOrigin(),
  ]);
  const rows = list.map((gift) => toGiftRow(gift));
  const opened = rows.filter((g) => g.openedAt).length;
  const replies = rows.filter((g) => g.reaction).length;
  const scheduled = rows.filter((g) => g.isLocked).length;
  const latestReply = rows
    .filter((g) => g.repliedAt)
    .sort((a, b) => ((a.repliedAt ?? "") < (b.repliedAt ?? "") ? 1 : -1))[0];

  const stats = [
    { label: "هدايا عملتها", value: rows.length, hint: "كل واحدة معمولة بحب", tone: "bg-lilac" },
    { label: "اتفتحت", value: opened, hint: "فرحة وصلت لصاحبها", tone: "bg-lime" },
    { label: "ردود وصلتك", value: replies, hint: "ناس قالولك شكراً", tone: "bg-peach" },
    { label: "مجدولة", value: scheduled, hint: "مستنيّة ميعادها ⏳", tone: "bg-mint" },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <Chip tone="lime"><Sparkles className="size-4" /> لوحة الفرحة</Chip>
          <h1 className="mt-4 font-display text-[clamp(2.4rem,4vw,3.5rem)] leading-tight">أهلاً يا {user.name.split(" ")[0]} ♥</h1>
          <p className="mt-2 text-lg text-ink-soft">شوف الفرحة وصلت لفين، أو اعمل هدية جديدة.</p>
        </div>
        <Link href="/dashboard/new" className="btn btn-flame"><Plus className="size-5" /> اصنع هدية</Link>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => (
          <div key={stat.label} className="rise-in" style={{ animationDelay: `${index * 80}ms` }}>
            <StatCard label={stat.label} value={String(stat.value)} hint={stat.hint} tone={stat.tone} />
          </div>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        {latestReply ? (
          <div className="card rise-in relative overflow-hidden bg-white p-7" style={{ animationDelay: "200ms" }}>
            <span className="chip bg-peach">آخر رد وصلك</span>
            <div className="mt-5 flex items-start gap-5">
              <span className="float-soft grid size-20 shrink-0 place-items-center rounded-3xl border-2 border-ink bg-lime text-5xl shadow-hard-sm">
                {latestReply.reaction}
              </span>
              <div className="min-w-0">
                <p className="font-display text-2xl">من {latestReply.recipientName}</p>
                <p className="mt-2 leading-7 text-ink-soft">{latestReply.reply ? `«${latestReply.reply}»` : "بعتلك رد فعل على هديتك."}</p>
              </div>
            </div>
          </div>
        ) : null}
        <div className={`card rise-in relative overflow-hidden bg-ink p-7 text-paper sm:p-9 ${latestReply ? "" : "lg:col-span-2"}`} style={{ animationDelay: "260ms" }}>
          <div className="float-soft absolute -end-12 -top-12 size-48 rounded-full bg-flame" />
          <div className="relative max-w-2xl">
            <span className="chip bg-lime">فكرة اليوم ✳</span>
            <h2 className="mt-5 font-display text-3xl sm:text-4xl">جرّب هدية بميعاد تتفتح الساعة 12 بالليل.</h2>
            <p className="mt-3 leading-8 text-paper/75">عدّاد تنازلي يخلّي المستلم مستني اللحظة، وأول ما تيجي... كونفيتي!</p>
            <Link href="/dashboard/new" className="btn btn-lime mt-6">اعمل هدية بميعاد <ArrowLeft className="size-4" /></Link>
          </div>
        </div>
      </section>

      <div className="flex items-center justify-between">
        <h2 className="font-display text-3xl">آخر هداياك</h2>
        <Link href="/dashboard/gifts" className="flex items-center gap-2 text-sm font-bold">كل الهدايا <ArrowLeft className="size-4" /></Link>
      </div>
      <GiftsList origin={origin} showHeader={false} items={rows.slice(0, 3)} />
    </div>
  );
}
