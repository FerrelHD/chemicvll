-- =========================================================
-- Personal OS: 4-Pocket Budgeting, 16-15 Pay Cycle & Savings Goals
-- Safe, idempotent migration (safe to run multiple times)
-- =========================================================

-- 1. Wallets: 4-Pocket roles, BNI minimum buffer & daily default flag
ALTER TABLE public.wallets
  ADD COLUMN IF NOT EXISTS pocket_role VARCHAR(30),
  ADD COLUMN IF NOT EXISTS minimum_buffer NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_default_daily BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.wallets
  DROP CONSTRAINT IF EXISTS wallets_pocket_role_check;

ALTER TABLE public.wallets
  ADD CONSTRAINT wallets_pocket_role_check
  CHECK (
    pocket_role IS NULL OR
    pocket_role IN ('locked_savings', 'fixed_bills', 'planned_events', 'daily_free')
  );

-- 2. Savings Goals: Sub-pocket kind & monthly locked floor (MacBook Pro M1 / Dana Darurat)
ALTER TABLE public.savings_goals
  ADD COLUMN IF NOT EXISTS goal_kind VARCHAR(30) DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS monthly_locked_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_allocation_locked BOOLEAN NOT NULL DEFAULT false;

-- 3. Budget Plans: 4-Pocket cycle configuration, event budgets, rebalancing & sweep log
ALTER TABLE public.budget_plans
  ADD COLUMN IF NOT EXISTS pocket_config JSONB;

-- 4. Ensure savings_goals is included in Realtime publication
DO $$
BEGIN
  EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE savings_goals';
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
