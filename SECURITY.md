# FARHA DIGITAL — Security & Operations

هذا الملف يشرح كل قرار أمني، وأين يوجد، وليه. المبدأ: **الفرونت غير موثوق**. كل صلاحية أو سعر أو رصيد يُحسم في PostgreSQL أو على السيرفر.

## 1. نموذج التهديد باختصار
- مهاجم معه `anon key` و/أو جلسة عميل عادية، ويستطيع قراءة كود الواجهة وإرسال طلبات Supabase مباشرة.
- بائع يحاول الوصول لمكتبة/منتجات بائع آخر أو تعديل سعر مباشرة.
- عميل يحاول تعديل رصيده أو تحويل أموال أو استخدام نفس زر الشراء عدة مرات.
- حماية كلمة المرور/الجلسة مسؤولية Supabase Auth (email/password + email confirmation). لا OTP/SMS/MFA في هذه النسخة.

## 2. قاعدة البيانات (المصدر الوحيد للحقيقة)
الملف: `supabase/migrations/20261220_wallet_library_security.sql`

| القرار | السبب |
|---|---|
| `user_roles` منفصل عن `users.role` | الدور للتحقق الأمني لا يُقرأ من `user_metadata` ولا من الـ JWT. الكتابة عبر `admin_set_role()` فقط. أول أدمن من SQL (تم bootstrap من حسابات owner/admin الحالية). |
| `wallets.balance numeric(12,2) check (balance >= 0)` | يمنع أي رصيد سالب حتى لو أخطأ السيرفر. `version` للـ optimistic updates والمراجعة. |
| `wallet_transactions` مع `reference unique` و`idempotency_key unique` | منع تكرار نفس التحويل أو نفس عملية الشراء. |
| حراس append-only (`deny_row_mutation`) على `wallet_transactions`, `audit_log`, `seller_earnings`, `download_events` | منع UPDATE/DELETE/TRUNCATE. الاختبارات 7 تثبت ذلك. |
| `security definer` + `set search_path = public, pg_temp` في كل الدوال | منع search_path hijacking. الهوية من `auth.uid()` عبر `app_uid()` فقط، وليس من أي parameter. |
| `revoke all ... from anon` + grants صريحة | Least privilege. anon يقرأ فقط المنتجات النشطة/المتاجر المعتمدة. |
| Admin RPCs (`admin_topup`, `admin_adjust_wallet`, `admin_review_topup`, `admin_set_role`, `approve_shop`, `reconcile_wallets`) ممنوعة على `anon`,`authenticated` ومسموحة لـ `service_role` فقط | حتى لو استدعاها العميل بالـ anon key، سيرفضها Postgres قبل وصول منطق الدالة. السيرفر يتحقق من الدور قبل الاستدعاء، والدالة تتحقق مرة أخرى داخليًا. |
| RLS policies منفصلة لكل عملية، `to authenticated`/`to anon` صراحة | لا `using(true)` إلا محتوى الكتالوج العام (منتجات نشطة لمكتبات معتمدة). لا سياسات كتابة على الجداول المالية. |
| `record_download()` يتحقق من الطلب المدفوع والحد الأقصى | التحميل ليس مرتبطًا بمعرّف ملف في الـ request. |
| `reconcile_wallets()` | مراجعة دورية: `balance` لازم يساوي مجموع الحركات، وأي فرق يُسجل في `wallet_incidents`. |

### RLS على كل جدول
migration يفعّل RLS على **كل** جداول `public` عبر loop، ثم يضيف سياسات صريحة. أي جدول بدون سياسة = ممنوع (deny by default).

## 3. المال: المسارات الممكنة فقط
1. **شحن يدوي**: العميل يرسل `topup_requests` (مع إثبات في bucket خاص) ← الأدمن يتحقق من التحويل الحقيقي ← `admin_review_topup(approve)` ← `admin_topup` داخليًا: تحديث الرصيد + حركة + audit في نفس الـ transaction.
2. **شراء**: `buy_product(product_id, idempotency_key)`:
   - قفل منتج + قفل استشاري على المفتاح (`pg_advisory_xact_lock`) ← إعادة المحاولة ترجع نفس النتيجة بدون خصم.
   - السعر من صف المنتج (`price_cents / 100`) وليس من الطلب.
   - خصم مشروط `where balance >= price` + `FOUND` ← منع السحب على المكشوف وتزامن الطلبات.
   - إنشاء order + order_item + `seller_earnings` (append-only) + عمولة البائع + رصيد البائع المعلق في نفس المعاملة.
   - `reference` = معرّف الطلب، `idempotency_key` = مفتاح العميل.
3. **لا تحويلات بين المستخدمين، ولا سحب، ولا Webhook، ولا بوابة دفع.**
4. إثبات الدفع مجرد ملاحظة: `proof_url` لا يضيف رصيدًا أبدًا.

## 4. التطبيق (Next.js)
- كل mutation عبر Server Actions؛ التحقق من الجلسة بـ `getCurrentUser()` (يستخدم `getUser()`/sessions المخزن) وليس ببيانات من العميل.
- **Zod** على كل input (`src/lib/schemas.ts`): أرقام موجبة، حد أقصى للمبلغ، UUID، enums، أطوال.
- **Rate limiting** (`src/lib/rate-limit.ts` + `consume_rate_limit`): تسجيل الدخول/التسجيل/الشراء/الشحن/التحميل. عدّاد ذري في Postgres، والمفتاح hash (بدون بريد/آي بي صريح).
- **Idempotency**: مفتاح `crypto.randomUUID()` يُنشأ مرة لكل محاولة في واجهة الشراء، والزر يتقفل أثناء الإرسال، والقيد النهائي في DB.
- **Headers** في `next.config.ts`: CSP، `X-Frame-Options: DENY`، `Referrer-Policy`، HSTS، `nosniff`، Permissions-Policy، وإلغاء `X-Powered-By`.
- **الكاش**: لا كاش للصفحات المالية/الشخصية (`no-store`, `force-dynamic`)، و`revalidateTag` بعد الشحن/الشراء.
- **رفع الملفات**: تحقق من MIME الحقيقي والتوقيع، ضغط عبر sharp، تحويل إلى WebP، أسماء عشوائية، حدود حجم، وتخزين في buckets خاصة.
- **XSS**: لا `dangerouslySetInnerHTML` بمدخلات المستخدم.
- **Secrets**: `SUPABASE_SERVICE_ROLE_KEY` على السيرفر فقط (لا `NEXT_PUBLIC_`)، و`.env*` في `.gitignore`.

## 5. الملفات والتخزين
| Bucket | المحتوى | الوصول |
|---|---|---|
| `farha-media` | صور المنتجات (WebP مضغوط) + ملفات التصميم | خاص. صور الكتالوج تُمرر عبر `/api/media/file`؛ ملفات الدفع عبر `/api/download` فقط، برابط موقّع 60 ثانية. |
| `farha-pied` | إثباتات الدفع | خاص تمامًا. لا سياسة قراءة للعملاء، والوصول للأدمن فقط عبر `/api/media/file` بعد التحقق. |

التحميل: `GET /api/download?order=<id>&t=<ticket>`:
1. جلسة (401 بدونها)، 2. HMAC ticket قصير العمر (5 دقائق) مربوط بالمستخدم والطلب، 3. `record_download()` يتحقق من الطلب المدفوع والحد، 4. Signed URL 60 ثانية.
الاختبار 9 يثبت رفض التحميل بدون طلب ورفض الروابط المنتهية.

## 6. الاختبارات
```
npm test
# Set DATABASE_URL or SUPABASE_DB_URL to run the PostgreSQL integration suite.
```
8 اختبارات مساعدة تعمل بدون إعدادات، و17 اختبار PostgreSQL للتكامل يغطون الـ13 سيناريو المطلوبة (صلاحيات، self-role، سعر، idempotency، race، append-only، عزل البائع، تحميل، جلسة منتهية، anon، rate limit، مراجعة الرصيد). يتم تنفيذ اختبارات التكامل بأدوار Postgres حقيقية (`authenticated`, `anon`, `service_role`) وتتخطى نفسها بوضوح إذا لم يتم ضبط قاعدة البيانات.

## 7. ما يجب فعله في لوحة Supabase
- Auth: تأكيد الإيميل مفعل، password policy قوية (min 12 + leaked password protection)، rate limits، CAPTCHA.
- 2FA على حساب Supabase، وتقييد الأعضاء.
- PITR + تجربة استعادة دورية.
- Security Advisor / Performance Advisor بعد كل migration.
- Realtime: لا تفعّل إلا `orders` لصاحب الطلب عند الحاجة.
- Backups/Restore runbook.

## 8. Runbook
| الحادث | الإجراء |
|---|---|
| تسريب `service_role` | تدوير المفتاح فورًا، مراجعة `audit_log`، تعليق الجلسات، تدقيق حركات المحفظة و`reconcile_wallets()`. |
| سرقة حساب أدمن | `admin_set_role` لحسابه إلى customer (آخر أدمن محمي)، تدوير كلمة المرور من Supabase، مراجعة `audit_log`. |
| فرق في المحفظة | تشغيل `reconcile_wallets()`، مراجعة `wallet_incidents` و`wallet_transactions`، التسوية عبر `admin_adjust_wallet` مع سبب موثق. لا حذف لأي حركة. |
| روابط تحميل مسربة | الروابط موقعة وقصيرة العمر؛ إعادة توليدها من صفحة الطلب. |

## 9. قائمة تحقق قبل الإطلاق
- [ ] تشغيل `supabase/FULL_SCHEMA.sql` (أو `supabase/migrations/20261221_fix_constraints_and_wallet.sql` للترقية) على Supabase والتحقق من `Security Advisor`.
- [ ] إنشاء bucketين خاصين والتأكد أن `public=false`.
- [ ] تعيين `.env`: `DATABASE_URL`، `NEXT_PUBLIC_SUPABASE_URL`، `NEXT_PUBLIC_SUPABASE_ANON_KEY`، `SUPABASE_SERVICE_ROLE_KEY`، `APP_URL` (و`DOWNLOAD_TOKEN_SECRET` اختياري).
- [ ] تشغيل `npx vitest run` — كل الاختبارات خضراء.
- [ ] حذف حسابات العرض (`scripts/seed-demo.ts`) أو تدوير كلمات المرور.
- [ ] تعيين أول أدمن عبر `insert into user_roles` من SQL ثم `admin_set_role` لباقي الفريق.
- [ ] تفعيل Dependabot + `npm audit` في CI + secret scanning.
