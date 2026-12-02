-- Proposed DB Migration (V7 4R-B — NOT applied to Production Supabase)
-- Purpose: Persist user-scoped Custom Screener rules & saved presets in PostgreSQL.

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_screener_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  sort_field text NOT NULL DEFAULT 'value_traded',
  sort_dir text NOT NULL DEFAULT 'desc' CHECK (sort_dir IN ('asc', 'desc')),
  rules_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_screener_presets_user_updated
  ON public.user_screener_presets(user_id, updated_at DESC);

ALTER TABLE public.user_screener_presets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_screener_presets FROM PUBLIC, anon, authenticated;

COMMIT;
