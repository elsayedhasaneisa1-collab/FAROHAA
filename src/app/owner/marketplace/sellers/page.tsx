import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { sellerApplications, sellers, users } from "@/db/schema";
import { PageHeader } from "@/components/marketplace/seller-ui";
import { Pill, sellerStatusTone } from "@/components/marketplace/ui";
import { ApplicationActions, CommissionForm, SellerStatusControls, WalletAdjustForm } from "@/components/marketplace/admin-controls";
import { formatDateTime, formatEgp, SELLER_STATUS_LABEL } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

export default async function OwnerSellersPage() {
  const [applications, sellerRows] = await Promise.all([
    db
      .select({ app: sellerApplications, email: users.email })
      .from(sellerApplications)
      .innerJoin(users, eq(sellerApplications.userId, users.id))
      .orderBy(desc(sellerApplications.createdAt))
      .limit(100),
    db
      .select({ seller: sellers, email: users.email, name: users.name })
      .from(sellers)
      .innerJoin(users, eq(sellers.userId, users.id))
      .orderBy(desc(sellers.createdAt))
      .limit(200),
  ]);

  const pendingApplications = applications.filter((r) => r.app.status === "pending");
  const historyApplications = applications.filter((r) => r.app.status !== "pending").slice(0, 20);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="إدارة الشركاء" title="البائعون وطلبات الانضمام" description="راجع طلبات الانضمام، اعتمد البائع فيُنشأ متجره وترقى صلاحياته، حدد عمولة خاصة لكل بائع، أوقف المخالف، وسوّي المحافظ يدوياً." />

      {/* Pending applications */}
      <section className="card overflow-hidden">
        <header className="border-b-2 border-ink bg-peach/60 px-5 py-4">
          <h2 className="font-display text-2xl">طلبات انضمام جديدة ({pendingApplications.length})</h2>
        </header>
        {pendingApplications.length === 0 ? (
          <p className="p-6 text-sm font-bold text-muted">لا توجد طلبات معلقة.</p>
        ) : (
          <ul className="divide-y-2 divide-ink/10">
            {pendingApplications.map(({ app, email }) => (
              <li key={app.id} className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-2xl">{app.storeName}</p>
                    <Pill tone="yellow">طلب جديد</Pill>
                  </div>
                  <p className="mt-1 text-sm font-bold text-ink-soft">{email} · <span dir="ltr">{app.phone}</span></p>
                  {app.storeDescription ? <p className="mt-1 max-w-2xl text-sm font-semibold leading-7 text-ink-soft">{app.storeDescription}</p> : null}
                  <p className="mt-1 text-[11px] font-semibold text-muted">{formatDateTime(app.createdAt)}</p>
                </div>
                <ApplicationActions applicationId={app.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* All sellers */}
      <section className="card overflow-hidden">
        <header className="border-b-2 border-ink bg-paper px-5 py-4">
          <h2 className="font-display text-2xl">كل البائعين ({sellerRows.length})</h2>
        </header>
        {sellerRows.length === 0 ? (
          <p className="p-6 text-sm font-bold text-muted">لم تتم الموافقة على أي بائع بعد. اعتمد أول طلب انضمام بالأعلى.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px]">
              <thead>
                <tr className="border-b-2 border-ink/10">
                  <th className="px-4 py-3 text-start font-display">البائع / المتجر</th>
                  <th className="px-4 py-3 text-start font-display">الحالة</th>
                  <th className="px-4 py-3 text-start font-display">العمولة الخاصة</th>
                  <th className="px-4 py-3 text-start font-display">المبيعات</th>
                  <th className="px-4 py-3 text-start font-display">التقييم</th>
                  <th className="px-4 py-3 text-start font-display">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-ink/10">
                {sellerRows.map(({ seller, email, name }) => (
                  <tr key={seller.id}>
                    <td className="px-4 py-4">
                      <p className="font-black">{seller.displayName}</p>
                      <p className="text-xs font-bold text-ink-soft">{name} · {email}</p>
                      <p className="text-[11px] font-semibold text-muted">انضم {formatDateTime(seller.createdAt)}</p>
                      {seller.status === "suspended" && seller.suspendedReason ? (
                        <p className="mt-1 max-w-56 rounded-lg bg-peach px-2 py-1 text-[11px] font-black text-flame">سبب الإيقاف: {seller.suspendedReason}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-4"><Pill tone={sellerStatusTone(seller.status)}>{SELLER_STATUS_LABEL[seller.status] ?? seller.status}</Pill></td>
                    <td className="px-4 py-4"><CommissionForm sellerId={seller.id} currentBps={seller.commissionRateBps} /></td>
                    <td className="px-4 py-4 text-sm font-black tabular-nums">
                      {formatEgp(seller.totalSalesCents)}
                      <span className="block text-[11px] font-bold text-muted">{seller.totalOrders} طلب</span>
                    </td>
                    <td className="px-4 py-4 text-sm font-black tabular-nums">{(seller.ratingAvg / 100).toFixed(1)} ★<span className="block text-[11px] font-bold text-muted">{seller.reviewsCount} تقييم</span></td>
                    <td className="px-4 py-4">
                      <div className="flex min-w-56 flex-col items-start gap-2">
                        <SellerStatusControls sellerId={seller.id} status={seller.status} />
                        <WalletAdjustForm sellerId={seller.id} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Reviewed applications history */}
      {historyApplications.length > 0 ? (
        <section className="card overflow-hidden">
          <header className="border-b-2 border-ink bg-paper px-5 py-4">
            <h2 className="font-display text-2xl">سجل طلبات الانضمام المراجَعة</h2>
          </header>
          <ul className="divide-y-2 divide-ink/10">
            {historyApplications.map(({ app, email }) => (
              <li key={app.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-black">{app.storeName} · <span className="font-bold text-ink-soft">{email}</span></p>
                  {app.reviewNote ? <p className="text-xs font-semibold text-ink-soft">ملاحظة: {app.reviewNote}</p> : null}
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone={sellerStatusTone(app.status)}>{SELLER_STATUS_LABEL[app.status] ?? app.status}</Pill>
                  <span className="text-[11px] font-semibold text-muted">{app.reviewedAt ? formatDateTime(app.reviewedAt) : ""}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
