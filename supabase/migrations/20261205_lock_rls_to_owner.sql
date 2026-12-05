-- =========================================================
-- Lock every table to the app owner account.
--
-- Before: policies were USING (true), so the anon/publishable key shipped in the
-- browser bundle could read and write all data. After: only a signed-in user whose
-- app_metadata has chemicvll_owner = true gets access. app_metadata can only be set
-- with the service role, so a stranger signing up through the anon key gets nothing.
-- Server routes (Telegram webhook, cron, relay) use the service role and bypass RLS.
--
-- Run ONLY after:
--   1. Creating the owner user (Dashboard → Authentication → Add user, auto-confirm).
--   2. Flagging it (replace the email):
--        UPDATE auth.users
--        SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"chemicvll_owner": true}'
--        WHERE email = 'owner@example.com';
--   3. Setting SUPABASE_OWNER_EMAIL, SUPABASE_OWNER_PASSWORD and SUPABASE_SERVICE_ROLE_KEY
--      in the deployment env and deploying the matching app code.
-- =========================================================

DO $$
DECLARE
  tbl text;
BEGIN
  FOR tbl IN SELECT unnest(ARRAY[
    'projects', 'project_envs', 'wallets', 'transactions', 'subscriptions', 'tasks',
    'focus_sessions', 'career_pipelines', 'content_ideas', 'notes', 'dropzone_items',
    'budget_plans', 'habits', 'debt_trackers'
  ])
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Users can manage their own %I" ON public.%I', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Allow workspace access on %I" ON public.%I', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Owner only on %I" ON public.%I', tbl, tbl);
      -- (select auth.jwt()) is evaluated once per query instead of once per row.
      EXECUTE format(
        'CREATE POLICY "Owner only on %I" ON public.%I FOR ALL TO authenticated '
        || 'USING (((select auth.jwt()) -> ''app_metadata'' ->> ''chemicvll_owner'')::boolean IS TRUE) '
        || 'WITH CHECK (((select auth.jwt()) -> ''app_metadata'' ->> ''chemicvll_owner'')::boolean IS TRUE '
        || 'AND length(trim(user_id)) > 0)',
        tbl, tbl
      );
    END IF;
  END LOOP;
END $$;
