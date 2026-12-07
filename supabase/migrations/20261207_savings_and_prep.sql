-- =========================================================
-- Personal OS: Savings Goals & Career Interview Prep Migration
-- Safe, idempotent migration (safe to run multiple times)
-- =========================================================

-- 1. Savings Goals Table
CREATE TABLE IF NOT EXISTS public.savings_goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'ferrel',
  title VARCHAR(150) NOT NULL,
  target_amount NUMERIC(15, 2) NOT NULL,
  current_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
  target_date DATE,
  wallet_id TEXT,
  color VARCHAR(20) DEFAULT '#FF6B00',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_savings_goals_user_created
  ON public.savings_goals (user_id, created_at DESC);

ALTER TABLE public.savings_goals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow workspace access on savings_goals" ON public.savings_goals;
CREATE POLICY "Allow workspace access on savings_goals"
  ON public.savings_goals
  FOR ALL
  USING (true)
  WITH CHECK (length(trim(user_id)) > 0);

-- 2. Career Pipelines: Interview Prep & Company Dossier JSONB column
ALTER TABLE public.career_pipelines
  ADD COLUMN IF NOT EXISTS prep_data JSONB;
