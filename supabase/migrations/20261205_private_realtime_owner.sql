-- =========================================================
-- Owner-only Realtime (private channels).
--
-- The app joins personal-os-db-sync as a private channel; these policies let only
-- the flagged owner account read or send on Realtime channels.
--
-- Run after 20261205_lock_rls_to_owner.sql. Then, in the Supabase Dashboard:
--   Realtime → Settings → turn OFF "Allow public access", so nobody can join the
--   same topics as a public channel.
-- =========================================================

DROP POLICY IF EXISTS "Owner can receive realtime" ON realtime.messages;
CREATE POLICY "Owner can receive realtime"
  ON realtime.messages FOR SELECT TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'chemicvll_owner')::boolean IS TRUE);

DROP POLICY IF EXISTS "Owner can send realtime" ON realtime.messages;
CREATE POLICY "Owner can send realtime"
  ON realtime.messages FOR INSERT TO authenticated
  WITH CHECK (((select auth.jwt()) -> 'app_metadata' ->> 'chemicvll_owner')::boolean IS TRUE);
