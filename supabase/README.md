# FAROHAA على Supabase + Catbox

## 1) إعداد Supabase

1. أنشئ مشروعًا جديدًا في Supabase.
2. من **SQL Editor** الصق محتوى `schema.sql` واضغط **Run**. الملف آمن لإعادة التنفيذ: ينشئ الجداول الناقصة فقط، ولا يحذف أي جدول أو بيانات.
3. من **Project Settings → Database → Connection string** انسخ سلسلة **Session pooler** (منفذ 5432، تعمل على IPv4) وضعها في `DATABASE_URL`، واضبط `DATABASE_SSL=true`.
4. من **Project Settings → API** انسخ:
   - `Project URL` → `SUPABASE_URL`
   - `anon / publishable key` → `SUPABASE_ANON_KEY`
   - `service_role secret` → `SUPABASE_SERVICE_ROLE_KEY` (سيرفر فقط — لا تضعه أبدًا في متغيرات `NEXT_PUBLIC_*`).
5. انسخ `.env.example` إلى `.env` واملأ القيم، ثم `npm install && npm run dev`.
6. للتحقق من الاتصال: `node scripts/check-supabase.mjs`.

> **مهم:** لا تشغّل `npx drizzle-kit push` على Supabase. الأداة تعطّل RLS وتحذف سياساتها وقيود CHECK. أي تعديل على القاعدة يُطبَّق عبر `schema.sql` (ولإعادة توليده بعد تعديل القوالب: `node --experimental-strip-types scripts/gen-supabase-schema.mjs`). الحماية مفعّلة في `drizzle.config.ts`.

## 2) الجداول

| الجدول | الغرض |
| --- | --- |
| `users` | حسابات المستخدمين (مع Supabase Auth يكون `id` = معرّف `auth.users`) |
| `sessions` | جلسات الدخول — سيرفر فقط |
| `template_categories` / `templates` | مكتبة القوالب وتصنيفاتها (البذور تُنشأ من كود القوالب) |
| `gifts` | الهدايا المنشورة وبيانات التخصيص (`config` JSONB) |
| `media_assets` | روابط الصور المرفوعة + بصمة المحتوى لمنع تكرار الرفع |
| `orders` | الطلبات والمشتريات (تُنشأ من السيرفر فقط) |

## 3) الأمان (RLS)

- RLS مفعّل على كل الجداول.
- `authenticated`: يرى ويعدّل صفوفه فقط (`auth.uid() = user_id / owner_id / id`). لا يستطيع تعديل أو حذف بيانات مستخدم آخر، ولا إنشاء طلبات.
- `anon`: قراءة القوالب النشطة فقط؛ لا وصول إلى الهدايا أو المستخدمين أو الصور.
- `sessions` بلا سياسات: لا وصول إلا من السيرفر.
- تطبيق Next.js يتصل بقاعدة البيانات بصلاحية المالك (`postgres`) من جهة الخادم، فيتجاوز RLS، والحماية الأساسية تطبَّق في استعلامات السيرفر (كل عملية مفلترة بـ `user_id` الخاص بالجلسة). RLS طبقة حماية إضافية ضد أي وصول مباشر عبر PostgREST.

## 4) Supabase Auth (اختياري)

- `SUPABASE_AUTH_ENABLED=false` (الافتراضي): نظام الدخول الحالي (بريد/كلمة مرور مشفّرة) كما هو.
- `=true`: إنشاء الحسابات وتسجيل الدخول عبر Supabase Auth، مع بقاء جلسة الكوكيز الحالية. يُنشأ المستخدم عبر Service Role مع تأكيد البريد تلقائيًا (نفس سلوك النظام الحالي بلا تأكيد).
- الحسابات القديمة التي أُنشئت قبل التفعيل تواصل الدخول عبر التحقق المحلي.

### الدخول بحساب Google

- زر «الدخول بحساب Google» يظهر في صفحتي الدخول وإنشاء الحساب فقط عندما `SUPABASE_AUTH_ENABLED=true` (وإلا يبقى المسار معطّلًا والزر مخفيًا).
- في Supabase: **Authentication → Providers → Google** ثم أضف Client ID و Client Secret من Google Cloud Console.
- في **Authentication → URL Configuration → Redirect URLs** أضف `https://<domain>/auth/callback` (و `http://localhost:3000/auth/callback` للتطوير).
- المسار: `/auth/google` يبدأ التحويل (PKCE، والـ verifier في كوكي httpOnly لعشر دقائق)، و`/auth/callback` يبادل الكود، ينشئ الحساب محليًا إن لم يكن موجودًا، ثم يفتح الجلسة. لا تُخزَّن التوكنات في أي كوكي.

## 5) Catbox للصور

- الرفع من جهة الخادم فقط عبر `POST /api/upload` (يتطلب جلسة). المفاتيح لا تصل للمتصفح.
- يتحقق من النوع (JPG/PNG/WEBP/GIF/AVIF) والحجم (`IMAGE_MAX_BYTES`، افتراضي 8MB)، ويمنع تكرار رفع نفس الصورة ببصمة SHA-256، ويحدّ بـ 30 صورة لكل مستخدم كل 10 دقائق.
- `CATBOX_USERHASH` اختياري لكنه **مطلوب عمليًا**: Catbox ترد `412 Invalid uploader` على الرفع المجهول من شبكات كثيرة (السحابية وCloudflare).
- `IMAGE_UPLOAD_FALLBACK_LOCAL=true`: عند فشل Catbox تُحفظ الصورة محليًا (`data/uploads` وتُقدَّم عبر `/api/media/[file]`) بدل رفض الطلب. على منصات بلا قرص دائم لا تعتمد على هذا الخيار.
- راجع شروط Catbox وحدودها قبل الإطلاق: https://catbox.moe/

## 6) ترحيل بيانات موجودة من PostgreSQL محلي

```bash
pg_dump --data-only --no-owner --no-privileges "$OLD_DATABASE_URL" > farohaa-data.sql
psql "$DATABASE_URL" -f farohaa-data.sql
```

نفّذ `schema.sql` أولًا على القاعدة الجديدة. تحقّق من ترتيب الإدخال (المستخدمون ثم القوالب ثم الهدايا).

## 7) متغيرات البيئة

`DATABASE_URL`، `DATABASE_SSL`، `DATABASE_POOL_MAX`، `SUPABASE_URL`، `SUPABASE_ANON_KEY`، `SUPABASE_SERVICE_ROLE_KEY`، `SUPABASE_AUTH_ENABLED`، `CATBOX_USERHASH`، `CATBOX_API_URL`، `IMAGE_UPLOAD_PROVIDER`، `IMAGE_UPLOAD_FALLBACK_LOCAL`، `IMAGE_MAX_BYTES`، `APP_URL`، `COOKIE_SECURE`، `GOOGLE_SITE_VERIFICATION`. التفاصيل في `.env.example`.
