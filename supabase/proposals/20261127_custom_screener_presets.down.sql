-- Rollback proposal for 20261127_custom_screener_presets.sql (NOT executed against Production Supabase DB)
BEGIN;

DROP INDEX IF EXISTS public.idx_user_screener_presets_user_updated;
DROP TABLE IF EXISTS public.user_screener_presets;

COMMIT;
