-- Rollback proposal for 20261127_blk01_session_revocation_and_roles.sql (NOT executed against Production Supabase DB)
BEGIN;

DROP INDEX IF EXISTS public.idx_app_users_active_admins;

ALTER TABLE IF EXISTS public.app_users
  DROP CONSTRAINT IF EXISTS app_users_role_valid_chk,
  DROP COLUMN IF EXISTS role,
  DROP COLUMN IF EXISTS session_revoked_at;

COMMIT;
