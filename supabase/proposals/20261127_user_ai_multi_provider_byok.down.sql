-- Rollback proposal for 20261127_user_ai_multi_provider_byok.sql (NOT executed against Production Supabase DB)
BEGIN;

ALTER TABLE IF EXISTS public.user_ai_credentials
  DROP COLUMN IF EXISTS manual_model_id,
  DROP COLUMN IF EXISTS model_id,
  DROP COLUMN IF EXISTS base_url,
  DROP COLUMN IF EXISTS provider_mode;

COMMIT;
