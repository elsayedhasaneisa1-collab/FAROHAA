"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Activity,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  LayoutTemplate,
  Save,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  setGiftStatusAction,
  setTemplateActiveAction,
  setUserActiveAction,
  updatePlatformSettingsAction,
} from "@/app/owner/actions";

export type OwnerUserRow = { id: string; name: string; email: string; role: string; isActive: boolean; createdAt: string };
export type OwnerTemplateRow = { id: string; name: string; emoji: string; isFree: boolean; isActive: boolean; sortOrder: number };
export type OwnerGiftRow = {
  id: string;
  token: string;
  recipientName: string;
  senderName: string;
  status: string;
  template: string;
  createdAt: string;
  userEmail: string | null;
};
export type OwnerLogRow = { id: string; action: string; entityType: string; entityId: string; createdAt: string; actorName: string | null };
export type OwnerSettings = { site_name: string; allow_signups: boolean; maintenance_mode: boolean; default_template: string };
export type OwnerStats = {
  users: number;
  activeUsers: number;
  gifts: number;
  published: number;
  templates: number;
  activeTemplates: number;
  opens: number;
};

const TABS = [
  { id: "overview", label: "نظرة عامة", icon: Activity },
  { id: "users", label: "المستخدمون", icon: Users },
  { id: "templates", label: "القوالب", icon: LayoutTemplate },
  { id: "sites", label: "المواقع المنشأة", icon: Gift },
  { id: "logs", label: "سجل العمليات", icon: ShieldCheck },
  { id: "settings", label: "الإعدادات", icon: Settings },
] as const;

type TabId = (typeof TABS)[number]["id"];

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  } catch {
    return value;
  }
}

function StatCard({ label, value, hint, tone }: { label: string; value: number | string; hint?: string; tone: string }) {
  return (
    <div className={`card p-5 ${tone}`}>
      <p className="text-sm font-bold text-ink-soft">{label}</p>
      <p className="mt-3 font-display text-[2.6rem] leading-none tabular-nums">{value}</p>
      {hint ? <p className="mt-2 text-xs font-semibold text-muted">{hint}</p> : null}
    </div>
  );
}

function RowAction({
  onClick,
  children,
  tone = "white",
  confirm,
  title,
}: {
  onClick: () => Promise<unknown> | void;
  children: React.ReactNode;
  tone?: "white" | "flame" | "lime" | "ink";
  confirm?: string;
  title?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      title={title}
      disabled={pending}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(() => void onClick());
      }}
      className={`btn btn-sm ${tone === "flame" ? "btn-flame" : tone === "lime" ? "btn-lime" : tone === "ink" ? "btn-ink" : "btn-white"}`}
    >
      {pending ? "..." : children}
    </button>
  );
}

export function OwnerConsole({
  stats,
  users,
  templates,
  gifts,
  logs,
  settings,
}: {
  stats: OwnerStats;
  users: OwnerUserRow[];
  templates: OwnerTemplateRow[];
  gifts: OwnerGiftRow[];
  logs: OwnerLogRow[];
  settings: OwnerSettings;
}) {
  const [tab, setTab] = useState<TabId>("overview");
  const [saved, setSaved] = useState(false);
  const [settingsPending, startSettings] = useTransition();

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="chip bg-ink text-paper"><ShieldCheck className="size-4" /> منطقة المالك</span>
          <h1 className="mt-3 font-display text-[clamp(2.2rem,5vw,3.6rem)] leading-tight">لوحة تحكم المالك — FAROHAA</h1>
          <p className="mt-1 font-bold text-ink-soft">إحصائيات حقيقية من قاعدة البيانات + إدارة المستخدمين والقوالب والمواقع.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/owner/wallet" className="btn btn-white btn-sm">
            <ShieldCheck className="size-4" /> المحافظ والشحن اليدوي
          </Link>
          <Link href="/owner/market" className="btn btn-lime btn-sm">
            <ShieldCheck className="size-4" /> إدارة السوق والبائعين والأرباح
          </Link>
          <Link href="/" className="btn btn-white btn-sm">
            <ExternalLink className="size-4" /> عرض الموقع
          </Link>
        </div>
      </header>

      <nav className="mt-7 flex max-w-full gap-2 overflow-x-auto overscroll-x-contain pb-1" aria-label="أقسام لوحة المالك">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-pressed={active}
              className={`btn btn-sm shrink-0 ${active ? "btn-ink" : "btn-white"}`}
            >
              <Icon className="size-4" /> {item.label}
            </button>
          );
        })}
      </nav>

      <div className="mt-7">
        {tab === "overview" ? (
          <div className="space-y-8">
            <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatCard label="المستخدمون" value={stats.users} hint={`${stats.activeUsers} حساب مفعّل`} tone="bg-lilac" />
              <StatCard label="المواقع/الهدايا" value={stats.gifts} hint={`${stats.published} منشور`} tone="bg-peach" />
              <StatCard label="القوالب" value={stats.templates} hint={`${stats.activeTemplates} متاح`} tone="bg-lime" />
              <StatCard label="مرات الفتح" value={stats.opens} hint="إجمالي فتح الروابط" tone="bg-mint" />
            </section>

            <section className="card overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b-2 border-ink bg-paper-2 px-5 py-4">
                <h2 className="font-display text-2xl">أحدث المواقع المنشأة</h2>
                <button type="button" onClick={() => setTab("sites")} className="btn btn-white btn-sm">إدارة الكل</button>
              </div>
              <div className="divide-y-2 divide-ink/10">
                {gifts.slice(0, 6).map((gift) => (
                  <div key={gift.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <span className="text-2xl">🎄</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">إلى {gift.recipientName} — من {gift.senderName}</p>
                      <p className="truncate text-xs font-semibold text-muted">{gift.userEmail ?? "—"} · {formatDate(gift.createdAt)}</p>
                    </div>
                    <span className={`chip ${gift.status === "published" ? "bg-lime" : gift.status === "draft" ? "bg-paper-2" : "bg-flame/30"}`}>{gift.status}</span>
                    <Link href={`/g/${gift.token}`} target="_blank" className="btn btn-white btn-sm"><ExternalLink className="size-4" /> فتح</Link>
                  </div>
                ))}
                {gifts.length === 0 ? <p className="p-6 text-center font-bold text-muted">لا توجد مواقع بعد.</p> : null}
              </div>
            </section>

            <section className="card p-5">
              <h2 className="font-display text-2xl">أحدث سجلات العمليات</h2>
              <div className="mt-4 space-y-2">
                {logs.slice(0, 8).map((log) => (
                  <div key={log.id} className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-ink/10 bg-paper/60 px-4 py-2.5 text-sm">
                    <ShieldCheck className="size-4 shrink-0 text-[#8A6A1F]" />
                    <span className="font-black">{log.action}</span>
                    {log.entityType ? <span className="chip bg-white py-0 text-[11px]">{log.entityType}</span> : null}
                    <span className="ms-auto text-xs font-semibold text-muted">{log.actorName ?? "النظام"} · {formatDate(log.createdAt)}</span>
                  </div>
                ))}
                {logs.length === 0 ? <p className="p-4 text-center font-bold text-muted">لا سجلات بعد.</p> : null}
              </div>
            </section>
          </div>
        ) : null}

        {tab === "users" ? (
          <section className="card overflow-x-auto">
            <table className="w-full min-w-[760px] text-start text-sm">
              <thead>
                <tr className="border-b-2 border-ink bg-paper-2 text-start">
                  <th className="p-3 text-start">المستخدم</th>
                  <th className="p-3 text-start">الدور</th>
                  <th className="p-3 text-start">الحالة</th>
                  <th className="p-3 text-start">تاريخ التسجيل</th>
                  <th className="p-3 text-start">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-b border-ink/10 align-middle">
                    <td className="p-3">
                      <p className="font-bold">{user.name}</p>
                      <p dir="ltr" className="text-xs font-semibold text-muted">{user.email}</p>
                    </td>
                    <td className="p-3"><span className={`chip ${user.role === "owner" || user.role === "admin" ? "bg-ink text-paper" : "bg-white"}`}>{user.role}</span></td>
                    <td className="p-3">
                      <span className={`chip ${user.isActive ? "bg-lime" : "bg-flame/30"}`}>
                        {user.isActive ? <Check className="size-3.5" /> : <EyeOff className="size-3.5" />}
                        {user.isActive ? "مفعّل" : "معطّل"}
                      </span>
                    </td>
                    <td className="p-3 text-xs font-semibold text-muted">{formatDate(user.createdAt)}</td>
                    <td className="p-3">
                      <RowAction
                        tone={user.isActive ? "flame" : "lime"}
                        confirm={user.isActive ? `تعطيل حساب ${user.name}؟ لن يستطيع الدخول.` : `تفعيل حساب ${user.name}؟`}
                        onClick={() => setUserActiveAction(user.id, !user.isActive)}
                      >
                        {user.isActive ? <><EyeOff className="size-4" /> تعطيل</> : <><Eye className="size-4" /> تفعيل</>}
                      </RowAction>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        {tab === "templates" ? (
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {templates.map((template) => (
              <div key={template.id} className="card flex items-center gap-4 p-5">
                <span className="grid size-16 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-paper-2 text-4xl">{template.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-2xl leading-tight">{template.name}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold text-muted">
                    <span className="chip bg-white py-0 text-[10px]">{template.id}</span>
                    {template.isFree ? <span className="chip bg-lime py-0 text-[10px]">مجاني</span> : null}
                    <span className={`chip py-0 text-[10px] ${template.isActive ? "bg-mint" : "bg-flame/30"}`}>{template.isActive ? "ظاهر" : "مخفي"}</span>
                  </p>
                  <div className="mt-3">
                    <RowAction
                      tone={template.isActive ? "flame" : "lime"}
                      confirm={template.isActive ? `إخفاء قالب ${template.name} من المحرر؟` : `إظهار قالب ${template.name}؟`}
                      onClick={() => setTemplateActiveAction(template.id, !template.isActive)}
                    >
                      {template.isActive ? <><EyeOff className="size-4" /> إخفاء</> : <><Eye className="size-4" /> إظهار</>}
                    </RowAction>
                  </div>
                </div>
              </div>
            ))}
          </section>
        ) : null}

        {tab === "sites" ? (
          <section className="card overflow-x-auto">
            <table className="w-full min-w-[820px] text-start text-sm">
              <thead>
                <tr className="border-b-2 border-ink bg-paper-2">
                  <th className="p-3 text-start">الموقع</th>
                  <th className="p-3 text-start">القالب</th>
                  <th className="p-3 text-start">المالك</th>
                  <th className="p-3 text-start">الحالة</th>
                  <th className="p-3 text-start">التاريخ</th>
                  <th className="p-3 text-start">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {gifts.map((gift) => (
                  <tr key={gift.id} className="border-b border-ink/10 align-middle">
                    <td className="p-3">
                      <p className="max-w-[220px] truncate font-bold">إلى {gift.recipientName}</p>
                      <p className="max-w-[220px] truncate text-xs font-semibold text-muted">من {gift.senderName}</p>
                    </td>
                    <td className="p-3"><span className="chip bg-white py-0 text-[11px]">{gift.template}</span></td>
                    <td className="p-3 text-xs font-semibold text-muted">{gift.userEmail ?? "—"}</td>
                    <td className="p-3">
                      <span className={`chip ${gift.status === "published" ? "bg-lime" : gift.status === "draft" ? "bg-paper-2" : "bg-flame/30"}`}>{gift.status}</span>
                    </td>
                    <td className="p-3 text-xs font-semibold text-muted">{formatDate(gift.createdAt)}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Link href={`/g/${gift.token}`} target="_blank" className="btn btn-white btn-sm"><ExternalLink className="size-4" /></Link>
                        {gift.status !== "published" ? (
                          <RowAction tone="lime" onClick={() => setGiftStatusAction(gift.id, "published")}>نشر</RowAction>
                        ) : null}
                        {gift.status !== "archived" ? (
                          <RowAction tone="flame" confirm="أرشفة هذا الموقع؟ لن يظهر للجمهور." onClick={() => setGiftStatusAction(gift.id, "archived")}>أرشفة</RowAction>
                        ) : (
                          <RowAction tone="ink" onClick={() => setGiftStatusAction(gift.id, "published")}>استعادة</RowAction>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        {tab === "logs" ? (
          <section className="card p-5">
            <h2 className="font-display text-2xl">سجل العمليات</h2>
            <div className="mt-4 space-y-2">
              {logs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-ink/10 bg-paper/60 px-4 py-3 text-sm">
                  <Activity className="size-4 shrink-0 text-[#8A6A1F]" />
                  <span className="font-black">{log.action}</span>
                  {log.entityType ? <span className="chip bg-white py-0 text-[11px]">{log.entityType}{log.entityId ? `:${log.entityId.slice(0, 8)}` : ""}</span> : null}
                  <span className="ms-auto text-xs font-semibold text-muted">{log.actorName ?? "النظام"} · {formatDate(log.createdAt)}</span>
                </div>
              ))}
              {logs.length === 0 ? <p className="p-6 text-center font-bold text-muted">لا توجد عمليات مسجلة بعد.</p> : null}
            </div>
          </section>
        ) : null}

        {tab === "settings" ? (
          <section className="card mx-auto max-w-2xl p-6 sm:p-8">
            <h2 className="font-display text-3xl">إعدادات المنصة</h2>
            <form
              action={async (formData) => {
                setSaved(false);
                startSettings(async () => {
                  const result = await updatePlatformSettingsAction(formData);
                  setSaved(result.ok);
                });
              }}
              className="mt-6 space-y-5"
            >
              <div>
                <label className="label" htmlFor="site_name">اسم المنصة</label>
                <input id="site_name" name="site_name" className="field" defaultValue={settings.site_name} maxLength={80} />
              </div>
              <div>
                <label className="label" htmlFor="default_template">القالب الافتراضي</label>
                <input id="default_template" name="default_template" className="field" defaultValue={settings.default_template} placeholder="royal" maxLength={40} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-ink/15 bg-paper/60 p-4 font-bold">
                  السماح بالتسجيل العام
                  <input type="checkbox" name="allow_signups" value="true" defaultChecked={settings.allow_signups} className="size-5 accent-[#151311]" />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-ink/15 bg-paper/60 p-4 font-bold">
                  وضع الصيانة
                  <input type="checkbox" name="maintenance_mode" value="true" defaultChecked={settings.maintenance_mode} className="size-5 accent-[#C81E3A]" />
                </label>
              </div>

              {saved ? <p role="status" className="rounded-2xl border-2 border-ink bg-lime px-4 py-3 text-sm font-black">تم حفظ الإعدادات في قاعدة البيانات.</p> : null}

              <button type="submit" disabled={settingsPending} className="btn btn-flame btn-lg w-full">
                <Save className="size-5" /> {settingsPending ? "جاري الحفظ..." : "حفظ الإعدادات"}
              </button>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
