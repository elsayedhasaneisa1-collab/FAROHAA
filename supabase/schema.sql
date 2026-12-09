-- =============================================================================
-- FAROHAA · Supabase / PostgreSQL schema
-- ملف مولّد بواسطة scripts/gen-supabase-schema.mjs — لا تحرّره يدويًا.
--
-- آمن وقابل لإعادة التنفيذ:
--   • ينشئ الجداول الناقصة فقط (create table if not exists).
--   • لا يحذف أي جدول أو عمود أو بيانات.
--   • يضيف الأعمدة/القيود/السياسات الناقصة، ويتحقق من القيود على البيانات القديمة
--     دون أن يفشل الملف إن كانت هناك صفوف قديمة مخالفة.
-- شغّله من Supabase Dashboard → SQL Editor (أو عبر psql).
-- =============================================================================

begin;

-- 0) دالة مساعدة لتحديث updated_at -------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  new.updated_at := now();
  return new;
end;
$fn$;

-- 1) المستخدمون ---------------------------------------------------------------
-- مع Supabase Auth يكون id مساويًا لمعرّف auth.users حتى تعمل سياسات auth.uid().
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null constraint users_email_unique unique,
  name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- 2) الجلسات (سيرفر فقط) ------------------------------------------------------
create table if not exists public.sessions (
  id text primary key,
  user_id uuid not null constraint sessions_user_id_users_id_fk references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists sessions_user_idx on public.sessions (user_id);
create index if not exists sessions_expires_idx on public.sessions (expires_at);

-- 3) تصنيفات القوالب ----------------------------------------------------------
create table if not exists public.template_categories (
  id text primary key,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 4) مكتبة القوالب ------------------------------------------------------------
create table if not exists public.templates (
  id text primary key,
  category_id text constraint templates_category_id_template_categories_id_fk references public.template_categories(id) on update cascade on delete restrict,
  name text not null,
  tagline text not null default '',
  description text not null default '',
  emoji text not null default '🎁',
  occasion text not null default '',
  price numeric(10,2) not null default 0,
  currency text not null default 'EGP',
  is_premium boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  cover_url text,
  definition jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists templates_category_idx on public.templates (category_id);
create index if not exists templates_active_sort_idx on public.templates (is_active, sort_order);

drop trigger if exists templates_set_updated_at on public.templates;
create trigger templates_set_updated_at
before update on public.templates
for each row execute function public.set_updated_at();

-- 5) الهدايا (الجدول الحالي — يُنشأ فقط إن لم يكن موجودًا) ---------------------
create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null constraint gifts_user_id_users_id_fk references public.users(id) on delete cascade,
  token text not null constraint gifts_token_unique unique,
  template text not null default 'surprise',
  config jsonb,
  recipient_name text not null,
  sender_name text not null,
  occasion text not null,
  message text not null,
  surprise_url text not null default '',
  effect text not null default 'confetti',
  unlock_at timestamptz,
  reaction text not null default '',
  reply text not null default '',
  replied_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz not null default now()
);
-- أعمدة أُضيفت في إصدارات لاحقة (إضافات آمنة على القواعد القائمة)
alter table public.gifts add column if not exists config jsonb;
alter table public.gifts add column if not exists effect text not null default 'confetti';
alter table public.gifts add column if not exists unlock_at timestamptz;
alter table public.gifts add column if not exists reaction text not null default '';
alter table public.gifts add column if not exists reply text not null default '';
alter table public.gifts add column if not exists replied_at timestamptz;
create index if not exists gifts_user_idx on public.gifts (user_id, created_at);

-- 6) مكتبة الصور المرفوعة (Catbox أو تخزين محلي) ----------------------------
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null constraint media_assets_owner_id_users_id_fk references public.users(id) on delete cascade,
  sha256 text not null,
  url text not null,
  provider text not null default 'catbox',
  mime_type text not null,
  size_bytes integer not null,
  original_name text not null default '',
  created_at timestamptz not null default now()
);
-- منع رفع نفس الصورة مرتين (بصمة المحتوى فريدة عالميًا)
create unique index if not exists media_assets_sha256_idx on public.media_assets (sha256);
create index if not exists media_assets_owner_created_idx on public.media_assets (owner_id, created_at);

-- 7) الطلبات والمشتريات (تُنشأ من السيرفر فقط) -------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null constraint orders_user_id_users_id_fk references public.users(id) on delete cascade,
  gift_id uuid constraint orders_gift_id_gifts_id_fk references public.gifts(id) on delete set null,
  template_id text constraint orders_template_id_templates_id_fk references public.templates(id) on update cascade on delete restrict,
  amount numeric(10,2) not null default 0,
  currency text not null default 'EGP',
  status text not null default 'pending',
  provider text not null default '',
  provider_ref text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_user_created_idx on public.orders (user_id, created_at);
create index if not exists orders_gift_idx on public.orders (gift_id);

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

-- 8) بذور الكتالوج (لا تُعدّل أي صف موجود) ------------------------------------
insert into public.template_categories (id, name, sort_order) values
  ('celebrations', 'احتفالات', 1),
  ('love', 'حب ورومانسية', 2),
  ('memories', 'ذكريات', 3),
  ('fun', 'مرح وتحديات', 4),
  ('general', 'عام', 5)
on conflict (id) do nothing;

insert into public.templates (id, category_id, name, tagline, description, emoji, occasion, sort_order, is_active, definition) values
  ('birthday', 'celebrations', 'مفاجأة عيد الميلاد', 'مقدمة سينمائية، معرض صور، وشموع', 'تجربة عيد ميلاد كاملة: مقدمة باسم صاحب الهدية، معرض صور متحرك، تهنئة شخصية، مؤثرات احتفالية، ومفاجأة أخيرة تفاعلية.', '🎂', 'عيد ميلاد', 1, true, $json${"pageBg":"linear-gradient(165deg,#FFD1E3 0%,#FFE9A8 58%,#D9FF4F 135%)","primary":"#FF5A36","accent":"#FFB8D1","soft":"#FFF6FB","features":["مقدمة سينمائية بالاسم","معرض صور متحرك","شموع بتفاعل حقيقي","مفاجأة أخيرة"],"closedCta":"افتح مفاجأة عيد ميلادك","stageHint":"اتنقل بين المشاهد ودوس على الشموع","effect":"confetti"}$json$::jsonb),
  ('letter', 'love', 'رسالة إليك', 'ظرف أنيق ورسالة بتتفتح تدريجيًا', 'ظرف رقمي بتصميم راقٍ، حركة فتح سلسة، ورسالة تخرج وتنكشف تدريجيًا مع توقيع وصورة اختيارية.', '💌', 'حب واهتمام', 2, true, $json${"pageBg":"linear-gradient(165deg,#F1E6FF 0%,#FFE3EE 55%,#FFF3D4 130%)","primary":"#D6336C","accent":"#C9B8FF","soft":"#FFF7FB","features":["ظرف بتصميم أنيق","فتح تدريجي للرسالة","توقيع وصورة","خاتمة بقلوب"],"closedCta":"افتح رسالتك","stageHint":"دوس على الظرف وكمّل فتح الرسالة","effect":"hearts"}$json$::jsonb),
  ('memories', 'memories', 'ذكرياتنا', 'ألبوم صور وخط زمني للحظاتكم', 'خط زمني تفاعلي للذكريات، كل محطة فيها تاريخ وعنوان ووصف وصورة، ومشهد ختامي برسالة شخصية.', '📸', 'مناسبة خاصة', 3, true, $json${"pageBg":"linear-gradient(165deg,#DCEFFF 0%,#DDF6E7 55%,#F6F1E7 130%)","primary":"#0F766E","accent":"#9FD8FF","soft":"#F4FBF8","features":["خط زمني للذكريات","تاريخ وعنوان ووصف لكل صورة","ألبوم صور","مشهد ختامي"],"closedCta":"افتح ألبوم ذكرياتنا","stageHint":"تنقّل عبر المحطات الزمنية","effect":"stars"}$json$::jsonb),
  ('challenge', 'fun', 'تحدي أعز صديق', '10 أسئلة ونتيجة متحركة', 'لعبة أسئلة تفاعلية من 10 أسئلة بإجابات قابلة للتخصيص، مؤشر تقدم، وشاشة نتائج متحركة مع رسالة ختامية.', '🧩', 'للأصحاب', 4, true, $json${"pageBg":"linear-gradient(165deg,#E7FFB0 0%,#D9C6FF 55%,#FFD1BD 130%)","primary":"#6D28D9","accent":"#D9FF4F","soft":"#FAF7FF","features":["10 أسئلة تفاعلية","إجابات قابلة للتخصيص","مؤشر تقدم","شاشة نتائج متحركة"],"closedCta":"ابدأ تحدي أعز صديق","stageHint":"جاوب على 10 أسئلة وشوف نتيجتك","effect":"confetti"}$json$::jsonb),
  ('surprise', 'general', 'افتح هديتك', 'صندوق بيفتح تدريجيًا ومفاجأة إضافية', 'صندوق هدية تفاعلي بحركة فتح على مراحل، ظهور الصورة والرسالة، ومفاجأة إضافية اختيارية في النهاية.', '🎁', 'مفاجأة', 5, true, $json${"pageBg":"linear-gradient(165deg,#C9B8FF 0%,#F6F1E7 52%,#FFD1BD 135%)","primary":"#FF5A36","accent":"#D9FF4F","soft":"#FFFFFF","features":["فتح تدريجي للصندوق","ظهور صورة ورسالة","مفاجأة إضافية اختيارية","لحظة احتفال أخيرة"],"closedCta":"افتح هديتك","stageHint":"دوس على الصندوق وافتحه على مراحل","effect":"confetti"}$json$::jsonb),
  ('love', 'love', 'رسالة إليك', 'ظرف أنيق ورسالة بتتفتح تدريجيًا', 'ظرف رقمي بتصميم راقٍ، حركة فتح سلسة، ورسالة تخرج وتنكشف تدريجيًا مع توقيع وصورة اختيارية.', '💌', 'حب واهتمام', 6, false, $json${"pageBg":"linear-gradient(165deg,#F1E6FF 0%,#FFE3EE 55%,#FFF3D4 130%)","primary":"#D6336C","accent":"#C9B8FF","soft":"#FFF7FB","features":["ظرف بتصميم أنيق","فتح تدريجي للرسالة","توقيع وصورة","خاتمة بقلوب"],"closedCta":"افتح رسالتك","stageHint":"دوس على الظرف وكمّل فتح الرسالة","effect":"hearts"}$json$::jsonb),
  ('thanks', 'memories', 'ذكرياتنا', 'ألبوم صور وخط زمني للحظاتكم', 'خط زمني تفاعلي للذكريات، كل محطة فيها تاريخ وعنوان ووصف وصورة، ومشهد ختامي برسالة شخصية.', '📸', 'مناسبة خاصة', 7, false, $json${"pageBg":"linear-gradient(165deg,#DCEFFF 0%,#DDF6E7 55%,#F6F1E7 130%)","primary":"#0F766E","accent":"#9FD8FF","soft":"#F4FBF8","features":["خط زمني للذكريات","تاريخ وعنوان ووصف لكل صورة","ألبوم صور","مشهد ختامي"],"closedCta":"افتح ألبوم ذكرياتنا","stageHint":"تنقّل عبر المحطات الزمنية","effect":"stars"}$json$::jsonb),
  ('success', 'fun', 'تحدي أعز صديق', '10 أسئلة ونتيجة متحركة', 'لعبة أسئلة تفاعلية من 10 أسئلة بإجابات قابلة للتخصيص، مؤشر تقدم، وشاشة نتائج متحركة مع رسالة ختامية.', '🧩', 'للأصحاب', 8, false, $json${"pageBg":"linear-gradient(165deg,#E7FFB0 0%,#D9C6FF 55%,#FFD1BD 130%)","primary":"#6D28D9","accent":"#D9FF4F","soft":"#FAF7FF","features":["10 أسئلة تفاعلية","إجابات قابلة للتخصيص","مؤشر تقدم","شاشة نتائج متحركة"],"closedCta":"ابدأ تحدي أعز صديق","stageHint":"جاوب على 10 أسئلة وشوف نتيجتك","effect":"confetti"}$json$::jsonb)
on conflict (id) do nothing;

-- 9) القيود والتحقق من البيانات ------------------------------------------------
-- تُضاف كـ NOT VALID حتى لا يفشل الملف بسبب بيانات قديمة، ثم تُتحقق في كتلة محمية.
do $chk$
declare
  v_name text;
  v_table text;
  v_valid boolean;
begin
  if not exists (select 1 from pg_constraint where conname = 'users_email_format') then
    alter table public.users add constraint users_email_format
      check (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'gifts_token_format') then
    alter table public.gifts add constraint gifts_token_format
      check (token ~ '^[A-Za-z0-9_-]{32}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gifts_names_length') then
    alter table public.gifts add constraint gifts_names_length
      check (char_length(recipient_name) between 2 and 60 and char_length(sender_name) between 2 and 60) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gifts_message_length') then
    alter table public.gifts add constraint gifts_message_length
      check (char_length(message) between 10 and 600) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gifts_effect_allowed') then
    alter table public.gifts add constraint gifts_effect_allowed
      check (effect in ('confetti', 'hearts', 'stars')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gifts_reply_length') then
    alter table public.gifts add constraint gifts_reply_length
      check (char_length(reply) <= 280 and char_length(reaction) <= 8) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gifts_surprise_url_format') then
    alter table public.gifts add constraint gifts_surprise_url_format
      check (surprise_url = '' or (char_length(surprise_url) <= 1500 and surprise_url ~* '^https?://')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gifts_config_object') then
    alter table public.gifts add constraint gifts_config_object
      check (config is null or jsonb_typeof(config) = 'object') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'gifts_template_templates_id_fk') then
    alter table public.gifts add constraint gifts_template_templates_id_fk
      foreign key (template) references public.templates(id) on update cascade not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'template_categories_id_format') then
    alter table public.template_categories add constraint template_categories_id_format
      check (id ~ '^[a-z0-9_-]{2,40}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'templates_id_format') then
    alter table public.templates add constraint templates_id_format
      check (id ~ '^[a-z0-9_-]{2,40}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'templates_price_non_negative') then
    alter table public.templates add constraint templates_price_non_negative
      check (price >= 0) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'media_assets_sha256_format') then
    alter table public.media_assets add constraint media_assets_sha256_format
      check (sha256 ~ '^[0-9a-f]{64}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'media_assets_provider_allowed') then
    alter table public.media_assets add constraint media_assets_provider_allowed
      check (provider in ('catbox', 'local')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'media_assets_mime_allowed') then
    alter table public.media_assets add constraint media_assets_mime_allowed
      check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'media_assets_size_range') then
    alter table public.media_assets add constraint media_assets_size_range
      check (size_bytes > 0 and size_bytes <= 209715200) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'media_assets_url_format') then
    alter table public.media_assets add constraint media_assets_url_format
      check (url ~ '^https://files\.catbox\.moe/[A-Za-z0-9._-]+$' or url ~ '^/api/media/[A-Za-z0-9._-]+$') not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'orders_amount_non_negative') then
    alter table public.orders add constraint orders_amount_non_negative
      check (amount >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_status_allowed') then
    alter table public.orders add constraint orders_status_allowed
      check (status in ('pending', 'paid', 'failed', 'refunded', 'cancelled')) not valid;
  end if;

  -- التحقق من القيود على البيانات القديمة (لا يُفشل الملف)
  for v_name in
    select unnest(array[
      'users_email_format',
      'gifts_token_format', 'gifts_names_length', 'gifts_message_length', 'gifts_effect_allowed',
      'gifts_reply_length', 'gifts_surprise_url_format', 'gifts_config_object', 'gifts_template_templates_id_fk',
      'template_categories_id_format', 'templates_id_format', 'templates_price_non_negative',
      'media_assets_sha256_format', 'media_assets_provider_allowed', 'media_assets_mime_allowed',
      'media_assets_size_range', 'media_assets_url_format',
      'orders_amount_non_negative', 'orders_status_allowed'
    ])
  loop
    select conrelid::regclass::text, convalidated into v_table, v_valid
      from pg_constraint where conname = v_name;
    if v_table is not null and not v_valid then
      begin
        execute format('alter table %s validate constraint %I', v_table, v_name);
      exception when check_violation or foreign_key_violation then
        raise notice 'القيد % على الجدول % لم يُتحقق من البيانات القديمة (توجد صفوف مخالفة). القيد مطبّق على البيانات الجديدة فقط.', v_name, v_table;
      end;
    end if;
  end loop;
end
$chk$;

-- 10) Row Level Security -------------------------------------------------------
alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.gifts enable row level security;
alter table public.template_categories enable row level security;
alter table public.templates enable row level security;
alter table public.media_assets enable row level security;
alter table public.orders enable row level security;

do $rls$
begin
  if not exists (select 1 from pg_namespace where nspname = 'auth')
     or not exists (select 1 from pg_roles where rolname = 'anon')
     or not exists (select 1 from pg_roles where rolname = 'authenticated') then
    raise notice 'تم تخطّي سياسات RLS: مخطط auth أو الأدوار (anon/authenticated) غير موجودة (ليست بيئة Supabase).';
    return;
  end if;

  -- المستخدمون: كل مستخدم يرى ويعدّل صفّه فقط
  drop policy if exists users_select_own on public.users;
  create policy users_select_own on public.users for select to authenticated using (id = auth.uid());
  drop policy if exists users_insert_own on public.users;
  create policy users_insert_own on public.users for insert to authenticated with check (id = auth.uid());
  drop policy if exists users_update_own on public.users;
  create policy users_update_own on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
  -- sessions: بلا سياسات — لا وصول إلا من السيرفر (service_role)

  -- الهدايا: ملكية كاملة للمستخدم، ولا قراءة عامة (الرسائل خاصة)
  drop policy if exists gifts_select_own on public.gifts;
  create policy gifts_select_own on public.gifts for select to authenticated using (user_id = auth.uid());
  drop policy if exists gifts_insert_own on public.gifts;
  create policy gifts_insert_own on public.gifts for insert to authenticated with check (user_id = auth.uid());
  drop policy if exists gifts_update_own on public.gifts;
  create policy gifts_update_own on public.gifts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
  drop policy if exists gifts_delete_own on public.gifts;
  create policy gifts_delete_own on public.gifts for delete to authenticated using (user_id = auth.uid());

  -- كتالوج القوالب: قراءة عامة للقوالب النشطة فقط، والكتابة من السيرفر فقط
  drop policy if exists template_categories_public_read on public.template_categories;
  create policy template_categories_public_read on public.template_categories for select to anon, authenticated using (true);
  drop policy if exists templates_public_read on public.templates;
  create policy templates_public_read on public.templates for select to anon, authenticated using (is_active);

  -- مكتبة الصور: كل مستخدم يدير صوره فقط
  drop policy if exists media_assets_select_own on public.media_assets;
  create policy media_assets_select_own on public.media_assets for select to authenticated using (owner_id = auth.uid());
  drop policy if exists media_assets_insert_own on public.media_assets;
  create policy media_assets_insert_own on public.media_assets for insert to authenticated with check (owner_id = auth.uid());
  drop policy if exists media_assets_update_own on public.media_assets;
  create policy media_assets_update_own on public.media_assets for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
  drop policy if exists media_assets_delete_own on public.media_assets;
  create policy media_assets_delete_own on public.media_assets for delete to authenticated using (owner_id = auth.uid());

  -- الطلبات: قراءة طلباتك فقط؛ الإنشاء والتعديل من السيرفر (service_role) فقط
  drop policy if exists orders_select_own on public.orders;
  create policy orders_select_own on public.orders for select to authenticated using (user_id = auth.uid());
end
$rls$;

-- 11) الصلاحيات ----------------------------------------------------------------
do $grants$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    grant usage on schema public to anon;
    revoke all on public.users, public.sessions, public.gifts, public.media_assets, public.orders from anon;
    grant select on public.template_categories, public.templates to anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant usage on schema public to authenticated;
    grant select on public.template_categories, public.templates to authenticated;
    grant select, insert, update, delete on public.users, public.gifts, public.media_assets to authenticated;
    grant select on public.orders to authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema public to service_role;
    grant all on all tables in schema public to service_role;
  end if;
end
$grants$;

-- إعادة تحميل مخطط PostgREST (Supabase)
notify pgrst, 'reload schema';

commit;
