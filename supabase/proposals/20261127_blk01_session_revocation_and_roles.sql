-- Proposed DB Migration (from pre-override BLK-01 / V8 candidate, isolated in V7 proposal store)
-- NOT executed against Production Supabase DB during V7.

BEGIN;

ALTER TABLE IF EXISTS public.app_users
  ADD COLUMN IF NOT EXISTS session_revoked_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'member';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'app_users_role_valid_chk'
  ) THEN
    ALTER TABLE public.app_users
      ADD CONSTRAINT app_users_role_valid_chk
      CHECK (role IN ('member', 'admin'));
  END IF;
END $$;

UPDATE public.app_users
SET role = 'admin'
WHERE lower(username) = 'budi' AND (role IS NULL OR role <> 'admin');

CREATE INDEX IF NOT EXISTS idx_app_users_active_admins
  ON public.app_users(username)
  WHERE role = 'admin' AND COALESCE(is_blocked, false) = false AND is_approved = true;

COMMIT;
