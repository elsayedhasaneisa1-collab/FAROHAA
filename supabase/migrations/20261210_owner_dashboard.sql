-- =============================================================================
-- FAROHAA — Owner Dashboard migration (2026-12-10)
-- -----------------------------------------------------------------------------
-- Standalone, idempotent migration for the EXISTING Farha Digital Supabase/Postgres
-- database. It does NOT create a new database, does NOT store any owner password,
-- and does NOT change the existing email/password (scrypt + sessions) auth system.
--
-- The owner is an EXISTING user identified by their Auth UID (auth.users.id /
-- public.users.auth_user_id / public.users.id). After deploying this file, grant
-- owner access with ONE SQL command in the Supabase SQL Editor:
--
--   SELECT public.make_owner('00000000-0000-0000-0000-000000000000');
--
-- The owner then opens:  <APP_URL>/owner
-- Server-side checks (src/lib/owner.ts + src/app/owner/actions.ts) protect every
-- query/action; hiding the navigation link is not treated as security.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Allow the 'owner' role on public.users
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check'
  ) THEN
    ALTER TABLE public.users DROP CONSTRAINT users_role_check;
  END IF;

  ALTER TABLE public.users
    ADD CONSTRAINT users_role_check
    CHECK (role IN ('user', 'merchant', 'admin', 'owner'));
END $$;

-- -----------------------------------------------------------------------------
-- 2. Owner audit trail (real operation logs shown in /owner)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL DEFAULT '',
  entity_id text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON public.audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_action_idx ON public.audit_logs (action, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. Platform settings (key/value, edited from the Owner Dashboard)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (key, value) VALUES
  ('site_name', to_jsonb('فرحة ديجيتال'::text)),
  ('allow_signups', 'true'::jsonb),
  ('maintenance_mode', 'false'::jsonb),
  ('default_template', to_jsonb('royal'::text))
ON CONFLICT (key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Role helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE auth.uid() IS NOT NULL
      AND (u.auth_user_id = auth.uid() OR u.id = auth.uid())
      AND u.role IN ('owner', 'admin')
      AND u.is_active = true
  );
$$;

-- Grant owner role to an EXISTING account by its Auth UID.
-- Executable by database owners / service_role only (NOT anon/authenticated).
CREATE OR REPLACE FUNCTION public.make_owner(p_auth_uid uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  IF p_auth_uid IS NULL THEN
    RAISE EXCEPTION 'p_auth_uid is required';
  END IF;

  UPDATE public.users
  SET role = 'owner',
      is_active = true,
      updated_at = now()
  WHERE auth_user_id = p_auth_uid OR id = p_auth_uid
  RETURNING id INTO v_user_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No existing user found for Auth UID %. Sign the account up first, then run make_owner.', p_auth_uid
      USING ERRCODE = 'no_data_found';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_user_id, 'owner.grant', 'user', v_user_id::text, jsonb_build_object('auth_uid', p_auth_uid));

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.make_owner(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.make_owner(uuid) TO postgres, service_role;

-- -----------------------------------------------------------------------------
-- 5. Prevent privilege escalation (extend existing trigger to include owner)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') AND NOT public.is_owner() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Insufficient privileges to modify protected user fields'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. RLS for the new Owner tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_logs_owner_select ON public.audit_logs;
CREATE POLICY audit_logs_owner_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_owner());

DROP POLICY IF EXISTS audit_logs_service_all ON public.audit_logs;
CREATE POLICY audit_logs_service_all ON public.audit_logs
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS platform_settings_owner_select ON public.platform_settings;
CREATE POLICY platform_settings_owner_select ON public.platform_settings
  FOR SELECT TO authenticated
  USING (public.is_owner());

DROP POLICY IF EXISTS platform_settings_owner_write ON public.platform_settings;
CREATE POLICY platform_settings_owner_write ON public.platform_settings
  FOR ALL TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

DROP POLICY IF EXISTS platform_settings_service_all ON public.platform_settings;
CREATE POLICY platform_settings_service_all ON public.platform_settings
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;

COMMIT;

-- =============================================================================
-- Setup steps after running this migration:
--   1) Create/login the owner account normally in FAROHAA (email + password),
--      or use an existing account.
--   2) Find its Auth UID in Supabase Dashboard -> Authentication -> Users
--      (or public.users.auth_user_id / public.users.id).
--   3) Run:  SELECT public.make_owner('<that-uuid>');
--   4) Sign in at /login and open /owner.
-- =============================================================================
