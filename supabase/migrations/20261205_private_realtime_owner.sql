-- =========================================================
-- Owner-only Realtime (private channels).
--
-- The daemon:control channel carried dev-server logs and machine telemetry to
-- anyone holding the public key, and let them inject fake log/heartbeat events.
-- The app now joins daemon:control and personal-os-db-sync as private channels;
-- these policies let only the flagged owner account read or send on them.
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
