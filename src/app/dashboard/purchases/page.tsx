import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq, inArray } from "drizzle-orm";
import { ShoppingBag } from "lucide-react";
import { db } from "@/db";
import { orderItems, orders } from "@/db/schema";
import { EmptyState, PageTitle, StatusChip } from "@/components/market/ui";
import { getCurrentUser } from "@/lib/auth";
import { formatDateAr, formatMoney, ORDER_STATUS_LABELS } from "@/lib/marketplace";

export const dynamic = "force-dynamic";

export default async function PurchasesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard/purchases");
  const list = await db.select().from(orders).where(eq(orders.userId, user.id)).orderBy(desc(orders.createdAt)).limit(100);
  const items = list.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, list.map((o) => o.id))) : [];
  const byOrder = new Map<string, typeof items>();
  for (const i of items) byOrder.set(i.orderId, [...(byOrder.get(i.orderId) ?? []), i]);

  return (
    <div className="page-enter">
      <PageTitle kicker="مشترياتي" title="طلباتك وهداياك المشتراة">
        <Link href="/marketplace" className="btn btn-flame"><ShoppingBag className="size-4" /> تصفح السوق</Link>
      </PageTitle>
      {list.length ? (
        <div className="grid gap-4">
          {list.map((o) => {
            const st = ORDER_STATUS_LABELS[o.status] ?? { label: o.status, tone: "bg-white" };
            const its = byOrder.get(o.id) ?? [];
            const needsAction = o.status === "pending" || ((o.status === "paid") && its.some((i) => i.fulfillmentStatus === "pending"));
            return (
              <Link key={o.id} href={`/orders/${o.orderNumber}`} className="card tilt flex flex-wrap items-center justify-between gap-3 bg-white p-5">
                <div className="min-w-0">
                  <p dir="ltr" className="text-start font-display text-xl">{o.orderNumber}</p>
                  <p className="truncate font-bold">{its.map((i) => i.title).join("، ") || "طلب"}</p>
                  <p className="text-sm text-muted">{formatDateAr(o.createdAt)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {needsAction ? <span className="chip bg-flame">{o.status === "pending" ? "أكمل الدفع" : "خصّص هديتك"}</span> : null}
                  <StatusChip {...st} />
                  <span className="font-display text-2xl tabular-nums">{formatMoney(o.totalCents)}</span>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <EmptyState title="لسه ما اشتريتش هدايا" hint="استكشف هدايا الصنّاع في السوق واشترِ أول هدية." action={<Link href="/marketplace" className="btn btn-lime">افتح السوق</Link>} />
      )}
    </div>
  );
}
