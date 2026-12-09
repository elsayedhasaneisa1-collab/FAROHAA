-- FAROHAA Christmas Magic. Safe / re-runnable catalog migration.
-- Preserves all gifts, tokens, purchases, legacy configurations and template rows.
-- No DDL or new authentication/storage system is introduced.
BEGIN;

INSERT INTO public.template_categories (slug, name_ar, description, icon, sort_order, is_active)
VALUES ('christmas', 'سحر الكريسماس', 'ليلة شتوية تفاعلية ورسالة سانتا ومفاجأة خاصة.', '🎄', 0, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.templates (
  id, category_id, name, tagline, description, emoji, occasion, default_effect,
  page_bg, primary_color, accent_color, soft_color, closed_cta, stage_hint,
  features, default_config, is_free, price_cents, currency, is_active, sort_order
) VALUES (
  'christmas',
  (SELECT id FROM public.template_categories WHERE slug = 'christmas'),
  'سحر الكريسماس',
  'Christmas Magic · ليلة مليانة مفاجآت',
  'ليلة شتوية سينمائية: شجرة مضيئة، رسالة من سانتا، صندوق ثلاثي الأبعاد، وأمنية للسنة الجديدة.',
  '🎄', 'الكريسماس', 'stars',
  'linear-gradient(155deg,#edf2e7 0%,#f6f1e7 55%,#eadcf6 100%)',
  '#FF5A36', '#D9FF4F', '#F6F1E7',
  'افتح مفاجأتك', 'اكتشف رسالة سانتا، ثم افتح هديتك وأضئ أمنيتك',
  '["ليلة ثلجية وشجرة مضيئة","ظرف سانتا التفاعلي","صندوق مفاجأة ثلاثي الأبعاد","أمنية السنة الجديدة"]'::jsonb,
  '{"christmasMessage":"","newYearWish":"","closing":"","photoUrl":"","photos":[]}'::jsonb,
  true, 0, 'EGP', true, 0
)
ON CONFLICT (id) DO UPDATE
SET is_active = true, is_free = true, price_cents = 0, sort_order = 0;

-- Retire only the old built-in templates from NEW gift selection, not published gifts.
-- Existing commercial/third-party rows are untouched.
UPDATE public.templates SET is_active = false
WHERE id IN ('birthday','letter','memories','challenge','surprise','love','thanks','success','classic','celebration')
  AND is_free = true AND is_active = true;

COMMIT;
